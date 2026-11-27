package com.nexus.backend.staff.product.service;

import com.nexus.backend.audit.AuditAction;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.review.repository.StaffReviewRepository;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class StaffProductReviewService {
    private final JdbcTemplate jdbc;
    private final ProductReviewLease tasks;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.auction.service.WinnerPaymentClock paymentClock;
    private final AuditService audit;
    private final ObjectMapper json;
    private final StaffReviewRepository reviewRepository;

    public StaffProductReviewService(JdbcTemplate jdbc, ProductReviewLease tasks, AuditService audit, ObjectMapper json,
                                     StaffReviewRepository reviewRepository) {
        this.jdbc = jdbc;
        this.tasks = tasks;
        this.audit = audit;
        this.json = json;
        this.reviewRepository = reviewRepository;
    }

    @Transactional
    public Map<String, Object> getForReview(long actorId, String productId) {
        long id = parseProduct(productId);
        var lease = tasks.requireLease(id, actorId, null);
        var product = product(id, false);
        var revision = pendingRevision(lease, product);
        var result = new LinkedHashMap<>(product);
        result.put("product_id", publicProduct(id));
        result.put("images", jdbc.queryForList("""
                select image_url from catalog.product_image where product_id = ?
                order by is_primary desc, display_order, image_id
                """, String.class, id));
        var sellers = jdbc.queryForList("""
                select u.user_id, u.user_name, count(distinct other.product_id) as total_products
                from catalog.inventory i join identity.users u on u.user_id = i.user_id
                join catalog.inventory other on other.user_id = u.user_id
                where i.product_id = ? group by u.user_id, u.user_name order by u.user_id limit 1
                """, id);
        if (!sellers.isEmpty()) {
            var seller = sellers.getFirst();
            var summary = new LinkedHashMap<String, Object>();
            summary.put("seller_id", PublicId.format(PublicId.USER, ((Number) seller.get("user_id")).longValue()));
            summary.put("seller_name", seller.get("user_name"));
            summary.put("total_products", seller.get("total_products"));
            summary.put("rating_score", null);
            result.put("seller", summary);
        } else {
            result.put("seller", null);
        }
        result.put("task", Map.of("task_id", PublicId.format("TSK", lease.id()), "task_type", lease.type(),
                "status", "IN_PROGRESS", "assignee_id", PublicId.format(PublicId.USER, lease.assignee()),
                "lease_expires_at", lease.expiresAt()));
        result.put("revision", revision == null ? null : Map.of(
                "revision_id", PublicId.format("REV", lease.revisionId()), "current", product, "proposed", revision));
        result.put("history", history(id));
        return result;
    }

    @Transactional
    public Map<String, Object> approve(long actorId, String productId) {
        return decide(actorId, parseProduct(productId), null, true, null);
    }

    @Transactional
    public Map<String, Object> reject(long actorId, String productId, String reason) {
        return decide(actorId, parseProduct(productId), null, false, reason);
    }

    @Transactional
    public void decideRequest(long actorId, long productId, long taskId, boolean approve, String reason) {
        decide(actorId, productId, taskId, approve, reason);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> sellerHistory(long sellerId, String productId) {
        long id = parseProduct(productId);
        if (!Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from catalog.inventory where product_id = ? and user_id = ?)
                """, Boolean.class, id, sellerId))) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found");
        }
        if (jdbc.queryForObject("select to_regclass('catalog.product_review_history')::text", String.class) == null) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Product review history requires migration V26");
        }
        return Map.of("product_id", publicProduct(id), "data", history(id));
    }

    private Map<String, Object> decide(long actorId, long id, Long taskId, boolean approve, String reason) {
        var lease = tasks.requireLease(id, actorId, taskId);
        var before = product(id, true);
        var revision = pendingRevision(lease, before);
        String explanation = approve || reason == null ? null : reason.strip();
        if (!approve && (explanation == null || explanation.isEmpty() || explanation.codePointCount(0, explanation.length()) > 500)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Reason is required (1–500 characters)");
        }

        String decision = approve ? "APPROVED" : "REJECTED";
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        if (revision != null) {
            if (approve) {
                applyRevision(id, revision, before);
                if (paymentClock != null) {
                    paymentClock.resumeForProduct(id); // người thắng đang chờ số đo: bắt đầu tính giờ thanh toán
                }
            }
            jdbc.update("update catalog.product_revision set status = ? where revision_id = ?", decision, lease.revisionId());
        }
        if (revision == null || approve) {
            jdbc.update("""
                    update catalog.product set review_status = ?, reviewed_by = ?, reviewed_at = ?, reject_reason = ?,
                        status = case when ? and status = 'DRAFT' then 'ACTIVE' else status end
                    where product_id = ?
                    """, decision, actorId, now, explanation, approve, id);
        }
        tasks.complete(lease, decision);
        var after = product(id, false);
        var auditState = new LinkedHashMap<>(after);
        if (revision != null) {
            auditState.put("revision_id", PublicId.format("REV", lease.revisionId()));
            auditState.put("revision_status", decision);
        }
        audit.record(actorId, approve ? AuditAction.PRODUCT_APPROVED : AuditAction.PRODUCT_REJECTED,
                "PRODUCT", publicProduct(id), explanation, null, before, auditState);
        reviewRepository.insertHistory(id, decision, explanation, actorId, now, lease.revisionId(), lease.id(), null);

        var response = new LinkedHashMap<String, Object>();
        response.put("product_id", publicProduct(id));
        response.put("review_status", after.get("review_status"));
        response.put("reviewed_by", PublicId.format(PublicId.USER, actorId));
        response.put("reviewed_at", now);
        response.put("reject_reason", explanation);
        response.put("task_id", PublicId.format("TSK", lease.id()));
        response.put("task_status", "DONE");
        if (revision != null) {
            response.put("revision_id", PublicId.format("REV", lease.revisionId()));
            response.put("revision_status", decision);
        }
        return response;
    }

    private JsonNode pendingRevision(ProductReviewLease.Lease lease, Map<String, Object> product) {
        if ("PRODUCT_REVIEW".equals(lease.type()) && "PENDING_REVIEW".equals(product.get("review_status"))) {
            return null;
        }
        if (lease.revisionId() != null && "APPROVED".equals(product.get("review_status"))) {
            var rows = jdbc.queryForList("""
                    select payload::text from catalog.product_revision
                    where revision_id = ? and status = 'PENDING_REVIEW'
                    """, String.class, lease.revisionId());
            if (!rows.isEmpty()) {
                return json.readTree(rows.getFirst());
            }
        }
        throw new ApiException(HttpStatus.CONFLICT, "Product or revision is not pending review");
    }

    private Map<String, Object> product(long id, boolean lock) {
        var rows = jdbc.queryForList("""
                select p.product_id, p.category_id, c.category_name, p.product_name, p.description,
                    p.product_condition, p.product_branch, to_jsonb(p)->>'serial_number' as serial_number,
                    p.price, p.sales_channel, p.review_status, p.status, p.reject_reason,
                    p.shipping_weight_grams,p.shipping_length_cm,p.shipping_width_cm,p.shipping_height_cm,
                    coalesce((select sum(i.total_quantity) from catalog.inventory i where i.product_id = p.product_id), 0)
                        as total_quantity
                from catalog.product p join catalog.category c on c.category_id = p.category_id
                where p.product_id = ?
                """ + (lock ? " for update of p" : ""), id);
        if (rows.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found");
        }
        return rows.getFirst();
    }

    private List<Map<String, Object>> history(long id) {
        return jdbc.query("""
                select h.decision, h.reason, h.decided_at, h.revision_id, t.created_at as submitted_at
                from catalog.product_review_history h left join ops.staff_task t on t.task_id = h.task_id
                where h.product_id = ?
                order by h.decided_at desc, h.history_id desc
                """, (rs, index) -> {
            var row = new LinkedHashMap<String, Object>();
            row.put("decision", rs.getString("decision"));
            row.put("reason", rs.getString("reason"));
            row.put("reviewer", "Review Staff");
            row.put("decided_at", rs.getObject("decided_at", OffsetDateTime.class));
            row.put("submitted_at", rs.getObject("submitted_at", OffsetDateTime.class));
            row.put("revision_id", PublicId.format("REV", rs.getObject("revision_id", Long.class)));
            return row;
        }, id);
    }

    private void applyRevision(long id, JsonNode revision, Map<String, Object> current) {
        if (!revision.isObject() || revision.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "Invalid product revision payload");
        }
        if (revision.path("parcelFillOnly").asBoolean(false)) {
            JsonNode base=revision.path("parcelFillBase");
            for (String key:List.of("category_id","product_name","description","product_condition","product_branch","serial_number","sales_channel","price","total_quantity",
                    "shipping_weight_grams","shipping_length_cm","shipping_width_cm","shipping_height_cm")) {
                String expected=base.path(key).isNull()?null:base.path(key).asText();
                String actual=current.get(key)==null?null:current.get(key).toString();
                if (key.equals("price") && actual!=null) actual=new java.math.BigDecimal(actual).stripTrailingZeros().toPlainString();
                if (!base.has(key) || !java.util.Objects.equals(expected,actual))
                    throw new ApiException(HttpStatus.CONFLICT,"Sản phẩm đã thay đổi sau khi gửi số đo. Vui lòng từ chối bản cũ và yêu cầu người bán gửi lại; không thay đổi dữ liệu phiên hoặc đơn hàng.");
            }
            var images=jdbc.queryForList("select image_url from catalog.product_image where product_id=? order by is_primary desc,display_order,image_id",String.class,id);
            if (!json.valueToTree(images).equals(revision.path("parcelFillImages")))
                throw new ApiException(HttpStatus.CONFLICT,"Ảnh sản phẩm đã thay đổi sau khi gửi số đo; cần gửi lại bản bổ sung.");
            var measured=new com.nexus.backend.product.service.PackedMeasurements(revision.path("shippingWeightGrams").asInt(),revision.path("shippingLengthCm").asInt(),
                    revision.path("shippingWidthCm").asInt(),revision.path("shippingHeightCm").asInt());
            measured.requireComplete();
            jdbc.update("update catalog.product set shipping_weight_grams=?,shipping_length_cm=?,shipping_width_cm=?,shipping_height_cm=? where product_id=?",
                    measured.weightGrams(),measured.lengthCm(),measured.widthCm(),measured.heightCm(),id);
            return;
        }
        // Sản phẩm đang ký gửi / đã lên lịch hoặc đang trong phiên: không đổi nội dung đã được định giá và công bố
        if (Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from ops.consignment c where c.product_id = ?
                                and c.status not in ('WITHDRAWN', 'REJECTED', 'UNSOLD', 'NOT_COMPLETED', 'CLOSED'))
                    or exists(select 1 from auction.auction a where a.product_id = ? and a.status in ('SCHEDULED', 'ACTIVE'))
                """, Boolean.class, id, id))) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Sản phẩm đang ký gửi hoặc đã lên lịch phiên; bản sửa nội dung không áp dụng được. Hãy từ chối bản sửa này.");
        }
        String category = field(revision, "category_id", "categoryId", current.get("category_id").toString());
        Long categoryId = PublicId.parse(PublicId.CATEGORY, category);
        if (categoryId == null || !Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from catalog.category where category_id = ? and status = 'ACTIVE')
                """, Boolean.class, categoryId))) {
            throw new ApiException(HttpStatus.CONFLICT, "Revision category is not active");
        }
        jdbc.update("""
                update catalog.product set category_id = ?, product_name = ?, description = ?,
                    product_condition = ?, product_branch = ?, serial_number = ?, price = cast(? as numeric),
                    shipping_weight_grams=cast(? as integer),shipping_length_cm=cast(? as integer),
                    shipping_width_cm=cast(? as integer),shipping_height_cm=cast(? as integer)
                where product_id = ?
                """, categoryId,
                field(revision, "product_name", "productName", current.get("product_name")),
                field(revision, "description", "description", current.get("description")),
                field(revision, "product_condition", "productCondition", current.get("product_condition")),
                field(revision, "product_branch", "productBranch", current.get("product_branch")),
                field(revision, "serial_number", "serialNumber", current.get("serial_number")),
                field(revision, "price", "price", current.get("price")),
                field(revision,"shipping_weight_grams","shippingWeightGrams",current.get("shipping_weight_grams")),
                field(revision,"shipping_length_cm","shippingLengthCm",current.get("shipping_length_cm")),
                field(revision,"shipping_width_cm","shippingWidthCm",current.get("shipping_width_cm")),
                field(revision,"shipping_height_cm","shippingHeightCm",current.get("shipping_height_cm")),id);
        // Bản sửa v0.8 không còn giá/số lượng (đã áp dụng ngay khi Seller sửa); bản sửa cũ còn thì vẫn áp như trước
        String quantity = field(revision, "total_quantity", "totalQuantity", null);
        if (quantity != null) {
            updateQuantity(id, quantity);
        }
        // Đổi bộ ảnh (BR-MOD-04): thay toàn bộ theo thứ tự, ảnh đầu là ảnh bìa. File ảnh cũ giữ lại làm chứng cứ đơn đã đặt.
        tools.jackson.databind.JsonNode images = revision.path("imageUrls");
        if (images.isArray() && !images.isEmpty()) {
            jdbc.update("delete from catalog.product_image where product_id = ?", id);
            for (int i = 0; i < images.size(); i++) {
                jdbc.update("insert into catalog.product_image (product_id, image_url, is_primary, display_order) values (?, ?, ?, ?)",
                        id, images.get(i).asString(), i == 0, i + 1);
            }
        }
    }

    private void updateQuantity(long id, String quantity) {
        int value;
        try {
            value = Integer.parseInt(quantity);
        } catch (NumberFormatException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "Invalid revision quantity");
        }
        var inventory = jdbc.queryForList("""
                select inventory_id, total_quantity from catalog.inventory
                where product_id = ? order by inventory_id for update
                """, id);
        int otherQuantity = inventory.stream().skip(1)
                .mapToInt(row -> ((Number) row.get("total_quantity")).intValue()).sum();
        int firstQuantity = value - otherQuantity;
        if (value < 0 || value > 1_000_000 || inventory.isEmpty() || jdbc.update("""
                update catalog.inventory set total_quantity = ?
                where inventory_id = ? and ? >= reserved_quantity + unavailable_quantity
                """, firstQuantity, inventory.getFirst().get("inventory_id"), firstQuantity) != 1) {
            throw new ApiException(HttpStatus.CONFLICT, "Revision quantity conflicts with current inventory");
        }
    }

    private String field(JsonNode object, String snake, String camel, Object fallback) {
        JsonNode node = object.get(snake);
        if (node == null) {
            node = object.get(camel);
        }
        return node == null ? (fallback == null ? null : fallback.toString()) : node.asText(null);
    }

    private long parseProduct(String value) {
        Long id = PublicId.parse(PublicId.PRODUCT, value);
        if (id == null || id <= 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found");
        }
        return id;
    }

    private String publicProduct(long id) {
        return PublicId.format(PublicId.PRODUCT, id);
    }
}
