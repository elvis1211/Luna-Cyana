package com.nexus.backend.staffops.support;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsFiles;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

/**
 * Khiếu nại trả hàng: người mua gửi (POST /buyer/complaints) → task SUPPORT_REQUEST → SUPPORT chấp nhận (sinh kiện hàng hoàn
 * cho OPERATIONS) hoặc từ chối (bắt buộc lý do). FINANCE hoàn tiền sau khi kho nghiệm thu (StaffFinanceService).
 * Khiếu nại đang mở giữ lại khoản giải ngân của đơn (điều kiện NO_DISPUTE).
 */
@Service
public class ComplaintService {

    public static final String REF_TYPE = "COMPLAINT";
    private static final List<String> REASONS = List.of("DEFECTIVE", "DAMAGED", "NOT_AS_DESCRIBED", "MISSING_PARTS");
    private static final Map<String, String> REASON_LABEL = Map.of(
            "DEFECTIVE", "Lỗi kỹ thuật / không hoạt động",
            "DAMAGED", "Hư hỏng khi vận chuyển",
            "NOT_AS_DESCRIBED", "Không đúng mô tả",
            "MISSING_PARTS", "Thiếu phụ kiện / bộ phận");

    private final JdbcTemplate jdbc;
    @org.springframework.beans.factory.annotation.Autowired
    private com.nexus.backend.staffops.finance.RefundTasks refundTasks;
    @org.springframework.beans.factory.annotation.Autowired
    private GhnClaimTasks ghnClaimTasks;
    private final OpsTasks tasks;
    private final OpsSettings settings;
    private final OpsFiles files;
    private final AuditService audit;
    private final ObjectMapper json = new ObjectMapper();

    public ComplaintService(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, OpsTasks tasks, OpsSettings settings, OpsFiles files, AuditService audit) {
        this.jdbc = opsJdbc.template();
        this.tasks = tasks;
        this.settings = settings;
        this.files = files;
        this.audit = audit;
    }

    // ===================================================================== Buyer

    /** Đơn của người mua đã giao, còn trong cửa sổ khiếu nại; mỗi sản phẩm một khiếu nại chưa bị từ chối */
    @Transactional
    public Map<String, Object> create(long buyerId, String orderId, String productId, String auctionId, String reason, String statement,
                                      Boolean sealIntact, List<MultipartFile> evidence) {
        return create(buyerId, orderId, productId, auctionId, reason, statement, sealIntact, evidence, null);
    }

    /**
     * quantity: số lượng trả (Mua trên sàn, mặc định cả số đã mua); hàng đấu giá chỉ trả nguyên lô (BR-RET-01).
     * Hàng Mua trên sàn trả về Seller, hàng đấu giá trả về kho Luna Cyana. Đơn chuyển RETURN_REQUESTED.
     */
    @Transactional
    public Map<String, Object> create(long buyerId, String orderId, String productId, String auctionId, String reason, String statement,
                                      Boolean sealIntact, List<MultipartFile> evidence, Integer quantity) {
        long order;
        long product;
        if (Ops.blankToNull(orderId) == null && Ops.blankToNull(auctionId) != null) {
            // "Đơn mua" của người mua dựng từ phiên đã thắng: tìm đơn qua tất toán phiên
            long auction = Ops.parse(PublicId.AUCTION, auctionId);
            List<Map<String, Object>> settled = jdbc.queryForList("""
                    select s.order_id, s.product_id from commerce.auction_settlement s join commerce.orders o on o.order_id = s.order_id
                    where s.auction_id = ? and o.user_id = ?""", auction, buyerId);
            if (settled.isEmpty()) {
                throw Ops.conflict("This auction has no paid order yet");
            }
            order = ((Number) settled.get(0).get("order_id")).longValue();
            product = ((Number) settled.get(0).get("product_id")).longValue();
        } else {
            order = Ops.parse(Ops.ORDER, Ops.required(orderId, "order_id"));
            product = Ops.parse(PublicId.PRODUCT, Ops.required(productId, "product_id"));
        }
        String r = Ops.oneOf(Ops.required(reason, "reason"), "reason", REASONS);
        String text = Ops.required(statement, "statement");
        if (text.length() < 20) {
            throw Ops.badRequest("statement must be at least 20 characters");
        }
        if (evidence == null || evidence.stream().allMatch(f -> f == null || f.isEmpty())) {
            throw Ops.badRequest("evidence is required");
        }
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select o.order_status, o.receipt_confirmed_at,
                       (select max(s.delivered_at) from logistics.shipment s where s.order_id = o.order_id) as delivered_at,
                       (select coalesce(sum(op.quantity), 0) from trading.order_product op where op.order_id = o.order_id and op.product_id = ?) as ordered,
                       (o.source_type in ('AUCTION', 'BUY_NOW')
                        or exists (select 1 from commerce.auction_settlement s where s.order_id = o.order_id)) as auction,
                       (select i.user_id from trading.order_product op join catalog.inventory i on i.inventory_id = coalesce(op.inventory_id,
                            (select min(ii.inventory_id) from catalog.inventory ii where ii.product_id = op.product_id))
                        where op.order_id = o.order_id and op.product_id = ? limit 1) as seller_id
                from commerce.orders o
                where o.order_id = ? and o.user_id = ?
                  and exists (select 1 from trading.order_product op where op.order_id = o.order_id and op.product_id = ?)
                for update of o""", product, product, order, buyerId, product);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> o = rows.get(0);
        OffsetDateTime delivered = (OffsetDateTime) o.get("delivered_at");
        if (delivered == null || !List.of("DELIVERED", "COMPLETED", "RETURN_REQUESTED").contains(o.get("order_status"))) {
            throw Ops.conflict("Only delivered orders can be returned");
        }
        if (o.get("receipt_confirmed_at") != null) {
            throw Ops.conflict("You confirmed receipt of this order, so it can no longer be returned");
        }
        if (Ops.now().isAfter(delivered.plus(settings.complaintWindow))) {
            throw Ops.conflict("The return window has closed");
        }
        boolean auction = Boolean.TRUE.equals(o.get("auction"));
        int ordered = Math.max(1, ((Number) o.get("ordered")).intValue());
        int qty = quantity == null ? ordered : quantity;
        if (auction && qty != ordered) {
            throw Ops.badRequest("Auction items can only be returned as the whole lot");
        }
        if (qty < 1 || qty > ordered) {
            throw Ops.badRequest("quantity must be between 1 and " + ordered);
        }
        List<Map<String, Object>> saved = files.save(evidence);
        long id;
        try {
            id = jdbc.queryForObject("""
                    insert into ops.complaint (order_id, product_id, buyer_id, reason, statement, seal_intact, evidence, status,
                                               seller_id, quantity, return_to)
                    values (?, ?, ?, ?, ?, ?, ?::jsonb, 'NEW', ?, ?, ?) returning complaint_id""", Long.class,
                    order, product, buyerId, r, text, !Boolean.FALSE.equals(sealIntact), json.writeValueAsString(saved),
                    o.get("seller_id"), qty, auction ? "WAREHOUSE" : "SELLER");
        } catch (DuplicateKeyException ex) {
            throw Ops.conflict("A complaint for this item is already open");
        }
        jdbc.update("update commerce.orders set order_status = 'RETURN_REQUESTED' where order_id = ? and order_status in ('DELIVERED', 'COMPLETED')",
                order);
        // Giữ khoản giải ngân của đơn trong lúc xử lý khiếu nại
        jdbc.update("update commerce.payout set status = 'ON_HOLD', hold_reason = 'Đơn đang có khiếu nại' where order_id = ? and status in ('NOT_ELIGIBLE', 'ELIGIBLE')", order);
        tasks.open(TaskTypes.SUPPORT_REQUEST, REF_TYPE, id, settings.slaSupport);
        return buyerView(id);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listForBuyer(long buyerId) {
        List<Map<String, Object>> data = new ArrayList<>();
        for (Long id : jdbc.queryForList("select complaint_id from ops.complaint where buyer_id = ? order by created_at desc", Long.class, buyerId)) {
            data.add(buyerView(id));
        }
        return map("data", data);
    }

    private Map<String, Object> buyerView(long id) {
        Map<String, Object> d = detail(id);
        Map<String, Object> v = new LinkedHashMap<>();
        for (String k : List.of("complaint_id", "order_id", "product_id", "product_name", "image_url", "reason", "defect_label", "status",
                "created_at", "updated_at", "statement", "evidence", "decision", "shipment", "refund", "window_ends_at",
                "quantity", "return_to", "ship_back_by", "shipped_back_at", "ship_back_tracking", "returned_at", "damage_cause",
                "return_waybill", "return_shipping_payer")) {
            v.put(k, d.get(k));
        }
        return v;
    }

    // ===================================================================== Staff SUPPORT

    private List<Map<String, Object>> rows() {
        return jdbc.query("""
                select c.complaint_id, c.reason, c.status, c.created_at, c.updated_at, p.product_name,
                       coalesce(bp.full_name, bu.user_name) as buyer_name,
                """ + SOURCE_SQL + " as source_type, " + """
                       t.task_id, t.status as task_status, t.assignee_id, t.lease_expires_at, coalesce(ap.full_name, au.user_name) as assignee_name
                from ops.complaint c join catalog.product p on p.product_id = c.product_id
                join identity.users bu on bu.user_id = c.buyer_id left join identity.profile bp on bp.user_id = c.buyer_id
                join commerce.orders o on o.order_id = c.order_id
                left join lateral (select x.task_id, x.status, x.assignee_id, x.lease_expires_at from ops.staff_task x
                                   where x.task_type = 'SUPPORT_REQUEST' and x.ref_type = 'COMPLAINT' and x.ref_id = c.complaint_id
                                     and x.status in ('OPEN', 'IN_PROGRESS') order by x.task_id desc limit 1) t on true
                left join identity.users au on au.user_id = t.assignee_id left join identity.profile ap on ap.user_id = t.assignee_id
                order by c.created_at desc, c.complaint_id desc""", (rs, i) -> {
            Map<String, Object> m = map(
                    "complaint_id", Ops.id(Ops.COMPLAINT, rs.getLong("complaint_id")),
                    "product_name", rs.getString("product_name"),
                    "reason", rs.getString("reason"),
                    "buyer_name", rs.getString("buyer_name"),
                    "status", rs.getString("status"),
                    "created_at", rs.getObject("created_at", OffsetDateTime.class),
                    "updated_at", rs.getObject("updated_at", OffsetDateTime.class));
            m.put("source_type", rs.getString("source_type"));
            m.put("task", taskOf(rs));
            return m;
        });
    }

    /** Nguồn mua của đơn bị khiếu nại: phiên đấu giá (có tất toán phiên / đơn đấu giá) hay Mua trên sàn */
    private static final String SOURCE_SQL = """
            case when o.source_type in ('AUCTION', 'BUY_NOW') or exists (select 1 from commerce.auction_settlement st where st.order_id = o.order_id)
                 then 'AUCTION' else 'DIRECT_SALE' end""";

    /** Task SUPPORT_REQUEST đang mở của khiếu nại: CSKH phải nhận task mới ra quyết định được */
    private static Map<String, Object> taskOf(java.sql.ResultSet rs) throws java.sql.SQLException {
        long taskId = rs.getLong("task_id");
        if (rs.wasNull()) {
            return null;
        }
        long assignee = rs.getLong("assignee_id");
        boolean assigned = !rs.wasNull();
        Map<String, Object> t = new LinkedHashMap<>();
        t.put("task_id", PublicId.format(com.nexus.backend.task.service.StaffTaskService.TASK_PREFIX, taskId));
        t.put("status", rs.getString("task_status"));
        t.put("assignee_id", assigned ? String.valueOf(assignee) : null);
        t.put("assignee_name", rs.getString("assignee_name"));
        t.put("lease_expires_at", rs.getObject("lease_expires_at", OffsetDateTime.class));
        return t;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> dashboard() {
        List<Map<String, Object>> all = rows();
        OffsetDateTime today = Ops.startOfTodayVn();
        return map("kpis", map(
                        "new_count", all.stream().filter(c -> "NEW".equals(c.get("status"))).count(),
                        "awaiting_return_count", all.stream().filter(c -> "AWAITING_RETURN".equals(c.get("status"))).count(),
                        "rejected_count", all.stream().filter(c -> "REJECTED".equals(c.get("status"))).count(),
                        "refunded_today_count", all.stream().filter(c -> "REFUNDED".equals(c.get("status"))
                                && !((OffsetDateTime) c.get("updated_at")).isBefore(today)).count()),
                "latest", all.stream().filter(c -> "NEW".equals(c.get("status"))).limit(6).toList());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> list(String status, String q) {
        String st = Ops.oneOf(status, "status", List.of("NEW", "AWAITING_RETURN", "REJECTED", "REFUNDED", "CLOSED"));
        String keyword = Ops.blankToNull(q);
        List<Map<String, Object>> base = rows().stream()
                .filter(c -> Ops.matches(keyword, (String) c.get("product_name"), (String) c.get("buyer_name"), (String) c.get("complaint_id"))).toList();
        Map<String, Object> counts = new LinkedHashMap<>();
        for (String s : List.of("NEW", "AWAITING_RETURN", "REJECTED", "REFUNDED", "CLOSED")) {
            counts.put(s, base.stream().filter(c -> s.equals(c.get("status"))).count());
        }
        return map("data", base.stream().filter(c -> st == null || st.equals(c.get("status"))).toList(), "counts", counts);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> detail(String complaintId) {
        return detail(Ops.parse(Ops.COMPLAINT, complaintId));
    }

    /**
     * Sản phẩm người mua đã mua, để CSKH đối chiếu với minh chứng: bản chụp lúc đặt (trading.order_product.product_snapshot:
     * ảnh, mô tả, tình trạng, thương hiệu, serial, giá), không phải bản người bán sửa sau đó. Đơn cũ chưa có bản chụp thì lấy
     * ảnh hiện tại của sản phẩm. Hàng đấu giá Premium kèm ảnh kho Luna Cyana chụp lúc nhận hàng.
     */
    @SuppressWarnings("unchecked")
    private Map<String, Object> listing(long orderId, long productId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select op.product_snapshot::text as snapshot, op.unit_price, op.auction_id, coalesce(op.source_type, o.source_type) as source_type,
                       o.order_time, p.product_name, p.description, p.product_condition, p.product_branch, p.serial_number
                from trading.order_product op join commerce.orders o on o.order_id = op.order_id
                join catalog.product p on p.product_id = op.product_id
                where op.order_id = ? and op.product_id = ? order by op.order_product_id limit 1""", orderId, productId);
        if (rows.isEmpty()) {
            return null;
        }
        Map<String, Object> r = rows.get(0);
        Map<String, Object> snap = r.get("snapshot") == null ? Map.of() : json.readValue(r.get("snapshot").toString(), Map.class);
        List<?> images = snap.get("image_urls") instanceof List<?> l && !l.isEmpty() ? l
                : jdbc.queryForList("""
                        select image_url from catalog.product_image where product_id = ?
                        order by is_primary desc, display_order, image_id""", String.class, productId);
        Long auctionId = r.get("auction_id") == null ? null : ((Number) r.get("auction_id")).longValue();
        List<String> warehousePhotos = List.of();
        if (auctionId != null) {
            List<String> raw = jdbc.queryForList("""
                    select o.photos::text from ops.inbound_order o join ops.consignment c on c.consignment_id = o.consignment_id
                    where c.auction_id = ? and c.service_type = 'PREMIUM' and o.status = 'RECEIVED'""", String.class, auctionId);
            if (!raw.isEmpty() && raw.get(0) != null) {
                List<?> photos = json.readValue(raw.get(0), List.class);
                warehousePhotos = photos.stream().map(ph -> ph instanceof Map<?, ?> m ? String.valueOf(m.get("url")) : String.valueOf(ph)).toList();
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from_snapshot", !snap.isEmpty());
        out.put("product_name", snap.getOrDefault("product_name", r.get("product_name")));
        out.put("description", snap.getOrDefault("description", r.get("description")));
        out.put("condition", snap.getOrDefault("product_condition", r.get("product_condition")));
        out.put("brand", snap.getOrDefault("product_branch", r.get("product_branch")));
        out.put("serial_number", snap.getOrDefault("serial_number", r.get("serial_number")));
        out.put("unit_price", r.get("unit_price"));
        out.put("images", images);
        out.put("source_type", auctionId != null ? "AUCTION" : r.get("source_type"));
        out.put("auction_id", auctionId == null ? null : PublicId.format(PublicId.AUCTION, auctionId));
        out.put("ordered_at", r.get("order_time"));
        out.put("warehouse_photos", warehousePhotos);
        return out;
    }

    Map<String, Object> detail(long id) {
        List<Map<String, Object>> found = jdbc.queryForList("""
                select c.*, p.product_name, coalesce(bp.full_name, bu.user_name) as buyer_name, o.shipping_fee, op.unit_price,
                       (select coalesce(sum(x.quantity), 0) from trading.order_product x where x.order_id = c.order_id) as order_quantity,
                       (select coalesce(sum(o2.quantity), 0) from ops.complaint o2
                        where o2.order_id = c.order_id and o2.status = 'REFUNDED' and o2.complaint_id <> c.complaint_id) as refunded_qty,
                       coalesce(sp.full_name, su.user_name) as seller_name,
                       coalesce(dp.full_name, du.user_name) as decided_by_name,
                       (select max(s.delivered_at) from logistics.shipment s where s.order_id = c.order_id) as delivered_at,
                       (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                        order by i.is_primary desc, i.display_order, i.image_id limit 1) as image_url
                from ops.complaint c join catalog.product p on p.product_id = c.product_id
                join identity.users bu on bu.user_id = c.buyer_id left join identity.profile bp on bp.user_id = c.buyer_id
                join commerce.orders o on o.order_id = c.order_id
                left join trading.order_product op on op.order_id = c.order_id and op.product_id = c.product_id
                left join identity.users du on du.user_id = c.decision_by left join identity.profile dp on dp.user_id = c.decision_by
                left join identity.users su on su.user_id = c.seller_id left join identity.profile sp on sp.user_id = c.seller_id
                where c.complaint_id = ?""", id);
        if (found.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> c = found.get(0);
        OffsetDateTime delivered = (OffsetDateTime) c.get("delivered_at");
        List<?> evidenceRaw = json.readValue(c.get("evidence").toString(), List.class);
        List<Map<String, Object>> evidence = evidenceRaw.stream().map(e -> {
            Map<?, ?> f = (Map<?, ?>) e;
            return map("name", f.get("name"), "url", f.get("url"), "type", f.get("type"), "caption", "Bằng chứng của người mua");
        }).toList();
        String status = (String) c.get("status");
        Map<String, Object> decision = c.get("decision_at") == null ? null : map(
                "verdict", "REJECTED".equals(status) ? "REJECTED" : "ACCEPTED",
                "by", c.get("decided_by_name"), "at", c.get("decision_at"), "note", c.get("decision_note"));
        BigDecimal price = c.get("unit_price") == null ? BigDecimal.ZERO : (BigDecimal) c.get("unit_price");
        int qty = ((Number) c.get("quantity")).intValue();
        // Cùng cách tính với Finance (REF-NEW-01): tiền hàng đã trả gồm VAT; yêu cầu làm đủ cả đơn nhận phần còn lại kèm ship lượt đi
        com.nexus.backend.staffops.finance.ClaimRefund.Amount refund = com.nexus.backend.staffops.finance.ClaimRefund.of(jdbc, id);
        boolean wholeOrder = refund.wholeOrder();
        BigDecimal shipping = refund.shipping();
        BigDecimal itemValue = refund.goods();
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("complaint_id", Ops.id(Ops.COMPLAINT, id));
        d.put("order_id", Ops.id(Ops.ORDER, ((Number) c.get("order_id")).longValue()));
        d.put("product_id", PublicId.format(PublicId.PRODUCT, ((Number) c.get("product_id")).longValue()));
        d.put("product_name", c.get("product_name"));
        d.put("image_url", c.get("image_url"));
        d.put("reason", c.get("reason"));
        d.put("buyer_name", c.get("buyer_name"));
        d.put("status", status);
        d.put("created_at", c.get("created_at"));
        d.put("updated_at", c.get("updated_at"));
        d.put("buyer_tier", null);
        d.put("statement", c.get("statement"));
        d.put("defect_label", REASON_LABEL.get((String) c.get("reason")));
        d.put("seal_intact", c.get("seal_intact"));
        d.put("channel", "Web");
        d.put("delivered_at", delivered);
        d.put("window_ends_at", delivered == null ? null : delivered.plus(settings.complaintWindow));
        d.put("evidence", evidence);
        d.put("listing", listing(((Number) c.get("order_id")).longValue(), ((Number) c.get("product_id")).longValue()));
        d.put("task", jdbc.query("""
                select t.task_id, t.status as task_status, t.assignee_id, t.lease_expires_at, coalesce(ap.full_name, au.user_name) as assignee_name
                from ops.staff_task t
                left join identity.users au on au.user_id = t.assignee_id left join identity.profile ap on ap.user_id = t.assignee_id
                where t.task_type in ('SUPPORT_REQUEST', 'RETURN_REVIEW') and t.ref_type = 'COMPLAINT' and t.ref_id = ? and t.status in ('OPEN', 'IN_PROGRESS')
                order by t.task_id desc limit 1""", rs -> rs.next() ? taskOf(rs) : null, id));
        d.put("decision", decision);
        d.put("ghn_task", jdbc.query("""
                select t.task_id, t.status as task_status, t.assignee_id, t.lease_expires_at,
                       coalesce(ap.full_name, au.user_name) as assignee_name
                from ops.staff_task t
                left join identity.users au on au.user_id=t.assignee_id
                left join identity.profile ap on ap.user_id=t.assignee_id
                where t.task_type='GHN_CLAIM_REVIEW' and t.ref_type='GHN_CLAIM' and t.ref_id=?
                  and t.status in ('OPEN','IN_PROGRESS') order by t.task_id desc limit 1
                """, rs -> rs.next() ? taskOf(rs) : null, id));
        d.put("shipment", shipment(id));
        Map<String, Object> postedRefund = jdbc.query("""
                select amount, recorded_at from commerce.complaint_refund where complaint_id=?
                """, rs -> rs.next() ? map("amount", rs.getBigDecimal("amount"),
                        "recorded_at", rs.getObject("recorded_at", OffsetDateTime.class)) : null, id);
        d.put("refund", map("hammer_price", itemValue, "unit_price", price, "quantity", qty, "shipping_fee", shipping,
                "storage_fee", BigDecimal.ZERO, "total", postedRefund == null ? refund.total() : postedRefund.get("amount"),
                "posted", postedRefund != null, "recorded_at", postedRefund == null ? null : postedRefund.get("recorded_at"),
                "whole_order", wholeOrder,
                "fee_refund", c.get("fee_refund"), "method", "Hoàn vào Ví Luna Cyana"));
        d.put("quantity", qty);
        d.put("seller_name", c.get("seller_name"));
        d.put("seller_response", c.get("seller_responded_at") == null ? null : map(
                "statement", c.get("seller_response"), "at", c.get("seller_responded_at"),
                "evidence", json.readValue(c.get("seller_evidence").toString(), List.class)));
        d.put("return_to", c.get("return_to"));
        d.put("damage_cause", c.get("damage_cause"));
        d.put("return_shipping_payer", c.get("return_shipping_payer"));
        d.put("return_shipping_fee", c.get("return_shipping_fee"));
        d.put("ship_back_by", c.get("ship_back_by"));
        d.put("shipped_back_at", c.get("shipped_back_at"));
        d.put("ship_back_tracking", c.get("ship_back_tracking"));
        d.put("return_waybill", c.get("return_waybill_code") == null ? null : map("carrier", "GHN", "code", c.get("return_waybill_code"),
                "destination", "WAREHOUSE".equals(c.get("return_to")) ? "Kho Luna Cyana" : "Người bán"));
        d.put("returned_at", c.get("returned_at"));
        d.put("return_condition_ok", c.get("return_condition_ok"));
        d.put("return_received_note", c.get("return_received_note"));
        d.put("closed_at", c.get("closed_at"));
        d.put("ghn_claim", "NONE".equals(c.get("ghn_claim_status")) ? null : map(
                "status", c.get("ghn_claim_status"), "code", c.get("ghn_claim_code"), "amount", c.get("ghn_claim_amount"),
                "note", c.get("ghn_claim_note"), "updated_at", c.get("ghn_claim_updated_at"),
                "compensated_to_seller_at", c.get("ghn_compensated_at")));
        return d;
    }

    private Map<String, Object> shipment(long complaintId) {
        List<Map<String, Object>> rows = jdbc.queryForList("select * from ops.return_package where complaint_id = ?", complaintId);
        if (rows.isEmpty()) {
            return null;
        }
        Map<String, Object> r = rows.get(0);
        String stage = (String) r.get("stage");
        List<Map<String, Object>> events = new ArrayList<>();
        events.add(map("at", r.get("created_at"), "title", "Đã tạo vận đơn hoàn", "detail", "Mã " + r.get("tracking_code"), "done", true));
        events.add(map("at", r.get("arrived_at"), "title", "Kho đã nhận kiện hoàn", "detail", "", "done", r.get("arrived_at") != null));
        events.add(map("at", r.get("completed_at"), "title", "Kho đã nghiệm thu", "detail",
                r.get("resolution") == null ? "" : r.get("resolution"), "done", "COMPLETED".equals(stage)));
        return map("carrier", "GHN", "tracking_code", r.get("tracking_code"),
                "status_label", switch (stage) {
                    case "AWAITING" -> "Đang gửi về kho";
                    case "INSPECTING" -> "Kho đang kiểm tra";
                    default -> "Đã nghiệm thu";
                },
                "eta", ((OffsetDateTime) r.get("created_at")).plusDays(3),
                "events", events);
    }

    /** Chấp nhận (tương thích API cũ): không phân loại nguyên nhân hư hỏng */
    @Transactional
    public Map<String, Object> accept(long staffId, String complaintId, String note) {
        return accept(staffId, complaintId, note, null);
    }

    /**
     * Chấp nhận Return; người gọi phải giữ task SUPPORT_REQUEST (mục 7.2, 7.3, BR-RET-03).
     * damageCause: TRANSPORT (hư do vận chuyển: GHN chịu, Seller không chịu phí gửi trả, mở hồ sơ khiếu nại GHN demo)
     * hoặc ORIGINAL (hàng lỗi từ đầu). Bắt buộc khi lý do là DAMAGED. Lý do hợp lệ còn lại: Seller chịu phí gửi trả.
     * Buyer có ship-back-window (mặc định 7 ngày) để gửi hàng. Hàng đấu giá về kho (kiện hoàn cho Operations),
     * hàng Mua trên sàn về Seller.
     */
    @Transactional
    public Map<String, Object> accept(long staffId, String complaintId, String note, String damageCause) {
        long id = Ops.parse(Ops.COMPLAINT, complaintId);
        long taskId = tasks.requireHeld(TaskTypes.SUPPORT_REQUEST, REF_TYPE, id, staffId);
        Map<String, Object> c = lock(id);
        if (!"NEW".equals(c.get("status"))) {
            throw Ops.conflict("Complaint already decided");
        }
        String n = Ops.required(note, "note");
        String cause = Ops.oneOf(Ops.upper(damageCause), "damage_cause", List.of("TRANSPORT", "ORIGINAL"));
        if (cause == null && "DAMAGED".equals(c.get("reason"))) {
            throw Ops.badRequest("damage_cause (TRANSPORT or ORIGINAL) is required for damaged items");
        }
        String payer = "TRANSPORT".equals(cause) ? "GHN" : "SELLER";
        BigDecimal returnFee = "SELLER".equals(payer)
                ? jdbc.queryForObject("select coalesce(shipping_fee, 0) from commerce.orders where order_id = ?", BigDecimal.class, c.get("order_id"))
                : BigDecimal.ZERO;
        jdbc.update("""
                update ops.complaint set status = 'AWAITING_RETURN', decision_by = ?, decision_at = now(), decision_note = ?, updated_at = now(),
                       damage_cause = ?, return_shipping_payer = ?, return_shipping_fee = ?, ship_back_by = now() + ? * interval '1 second',
                       ghn_claim_status = ?, ghn_claim_code = ?, ghn_claim_updated_at = ?
                where complaint_id = ?""",
                staffId, n, cause, payer, returnFee, settings.shipBackWindow.toSeconds(),
                "TRANSPORT".equals(cause) ? "FILED" : "NONE",
                "TRANSPORT".equals(cause) ? "GHNCL" + UUID.randomUUID().toString().substring(0, 8).toUpperCase() : null,
                "TRANSPORT".equals(cause) ? Ops.now() : null, id);
        // Vận đơn hoàn GHN do hệ thống tạo (chốt 26/11/2026): Buyer chỉ đóng gói và giao bưu tá, không thấy địa chỉ người nhận.
        // Hàng đấu giá về kho Luna Cyana (kiện hoàn cho Operations), hàng Mua trên sàn về địa chỉ lấy hàng của người bán.
        String waybill = "GHNRT" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        if ("WAREHOUSE".equals(c.get("return_to"))) {
            String seal = jdbc.queryForList("select seal_code from ops.outbound_package where order_id = ?", String.class, c.get("order_id"))
                    .stream().findFirst().orElse("TAG-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
            jdbc.update("insert into ops.return_package (complaint_id, stage, expected_tag, tracking_code) values (?, 'AWAITING', ?, ?)",
                    id, seal, waybill);
        }
        jdbc.update("update ops.complaint set return_waybill_code = ? where complaint_id = ?", waybill, id);
        tasks.complete(taskId, staffId, "ACCEPTED");
        if ("TRANSPORT".equals(cause)) ghnClaimTasks.openEligible(id);
        audit.record(staffId, "COMPLAINT_ACCEPTED", "COMPLAINT", Ops.id(Ops.COMPLAINT, id), n, null, map("status", "NEW"),
                map("status", "AWAITING_RETURN", "damage_cause", cause, "return_shipping_payer", payer));
        return detail(id);
    }

    /** Từ chối (bắt buộc lý do): đơn về COMPLETED nếu không còn khiếu nại mở, khoản giải ngân được xét lại */
    @Transactional
    public Map<String, Object> reject(long staffId, String complaintId, String reason) {
        long id = Ops.parse(Ops.COMPLAINT, complaintId);
        long taskId = tasks.requireHeld(TaskTypes.SUPPORT_REQUEST, REF_TYPE, id, staffId);
        Map<String, Object> c = lock(id);
        if (!"NEW".equals(c.get("status"))) {
            throw Ops.conflict("Complaint already decided");
        }
        String why = Ops.required(reason, "reason");
        jdbc.update("update ops.complaint set status = 'REJECTED', decision_by = ?, decision_at = now(), decision_note = ?, updated_at = now() where complaint_id = ?",
                staffId, why, id);
        releaseOrder(((Number) c.get("order_id")).longValue());
        tasks.complete(taskId, staffId, "REJECTED");
        audit.record(staffId, "COMPLAINT_REJECTED", "COMPLAINT", Ops.id(Ops.COMPLAINT, id), why, null, map("status", "NEW"), map("status", "REJECTED"));
        return detail(id);
    }

    /**
     * Khiếu nại kết thúc mà không hoàn (từ chối / quá hạn gửi trả): nếu đơn không còn khiếu nại mở thì RETURN_REQUESTED → COMPLETED
     * (mục 10, bảng trạng thái) và gỡ giữ khoản giải ngân.
     */
    void releaseOrder(long orderId) {
        boolean open = jdbc.queryForObject("""
                select count(*) from ops.complaint where order_id = ? and status in ('NEW', 'AWAITING_RETURN')""", Long.class, orderId) > 0;
        if (open) {
            return;
        }
        // ORD-02: không còn khiếu nại mở thì chốt trạng thái đơn theo tổng lượng đã hoàn (kể cả khi có claim REFUNDED trước đó):
        // hoàn đủ mọi món -> RETURNED; còn món người mua giữ lại -> COMPLETED. Không để đơn kẹt RETURN_REQUESTED.
        long ordered = jdbc.queryForObject("select coalesce(sum(quantity), 0) from trading.order_product where order_id = ?", Long.class, orderId);
        long refundedQty = jdbc.queryForObject(
                "select coalesce(sum(quantity), 0) from ops.complaint where order_id = ? and status = 'REFUNDED'", Long.class, orderId);
        if (ordered > 0 && refundedQty >= ordered) {
            jdbc.update("""
                    update commerce.orders set order_status = 'RETURNED', returned_at = coalesce(returned_at, now())
                    where order_id = ? and order_status = 'RETURN_REQUESTED'""", orderId);
        } else {
            jdbc.update("""
                    update commerce.orders set order_status = 'COMPLETED', completed_at = coalesce(completed_at, now())
                    where order_id = ? and order_status = 'RETURN_REQUESTED'""", orderId);
        }
        jdbc.update("""
                update commerce.payout set status = 'NOT_ELIGIBLE', hold_reason = null
                where order_id = ? and status = 'ON_HOLD' and hold_reason = 'Đơn đang có khiếu nại'""", orderId);
    }

    // ===================================================================== Buyer gửi trả

    /** Buyer báo đã gửi hàng trả (trong hạn ship_back_by); tracking tuỳ chọn */
    @Transactional
    public Map<String, Object> shipBack(long buyerId, String complaintId, String tracking) {
        long id = Ops.parse(Ops.COMPLAINT, complaintId);
        Map<String, Object> c = lock(id);
        if (((Number) c.get("buyer_id")).longValue() != buyerId) {
            throw Ops.notFound();
        }
        if (!"AWAITING_RETURN".equals(c.get("status"))) {
            throw Ops.conflict("Complaint is not awaiting the return shipment");
        }
        if (c.get("shipped_back_at") != null) {
            throw Ops.conflict("Return shipment already recorded");
        }
        OffsetDateTime by = (OffsetDateTime) c.get("ship_back_by");
        if (by != null && Ops.now().isAfter(by)) {
            throw Ops.conflict("The ship-back deadline has passed");
        }
        // Không nhập mã thì dùng vận đơn hoàn GHN hệ thống đã tạo
        jdbc.update("""
                update ops.complaint set shipped_back_at = now(), ship_back_tracking = coalesce(?, return_waybill_code), updated_at = now()
                where complaint_id = ?""", Ops.blankToNull(tracking), id);
        return buyerView(id);
    }

    /** Job: quá hạn gửi trả mà Buyer chưa gửi → CLOSED, bỏ kiện hoàn chờ, đơn về COMPLETED (mục 7.2 bước 3) */
    @Transactional
    public int closeExpired() {
        List<Map<String, Object>> expired = jdbc.queryForList("""
                select complaint_id, order_id from ops.complaint
                where status = 'AWAITING_RETURN' and shipped_back_at is null and ship_back_by < now()
                  and not exists (select 1 from ops.return_package r where r.complaint_id = ops.complaint.complaint_id and r.stage <> 'AWAITING')
                for update skip locked""");
        for (Map<String, Object> e : expired) {
            long id = ((Number) e.get("complaint_id")).longValue();
            jdbc.update("delete from ops.return_package where complaint_id = ? and stage = 'AWAITING'", id);
            jdbc.update("update ops.complaint set status = 'CLOSED', closed_at = now(), updated_at = now() where complaint_id = ?", id);
            releaseOrder(((Number) e.get("order_id")).longValue());
        }
        return expired.size();
    }

    // ===================================================================== Seller

    private Map<String, Object> lockForSeller(long sellerId, String complaintId) {
        long id = Ops.parse(Ops.COMPLAINT, complaintId);
        Map<String, Object> c = lock(id);
        Object owner = c.get("seller_id");
        if (owner == null || ((Number) owner).longValue() != sellerId) {
            throw Ops.notFound();
        }
        return c;
    }

    private Map<String, Object> sellerView(long id) {
        Map<String, Object> d = detail(id);
        Map<String, Object> v = new LinkedHashMap<>();
        for (String k : List.of("complaint_id", "order_id", "product_id", "product_name", "image_url", "reason", "defect_label", "status",
                "quantity", "created_at", "updated_at", "statement", "evidence", "seller_response", "decision", "return_to",
                "damage_cause", "return_shipping_payer", "return_shipping_fee", "ship_back_by", "shipped_back_at", "ship_back_tracking",
                "returned_at", "return_condition_ok", "ghn_claim", "window_ends_at", "return_waybill")) {
            v.put(k, d.get(k));
        }
        return v;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listForSeller(long sellerId, String status) {
        String st = Ops.oneOf(Ops.upper(status), "status", List.of("NEW", "AWAITING_RETURN", "REJECTED", "REFUNDED", "CLOSED"));
        List<Map<String, Object>> data = new ArrayList<>();
        for (Long id : jdbc.queryForList("""
                select complaint_id from ops.complaint where seller_id = ? and (cast(? as varchar) is null or status = ?)
                order by created_at desc""", Long.class, sellerId, st, st)) {
            data.add(sellerView(id));
        }
        return map("data", data);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> detailForSeller(long sellerId, String complaintId) {
        long id = Ops.parse(Ops.COMPLAINT, complaintId);
        Object owner = jdbc.query("select seller_id from ops.complaint where complaint_id = ?", (rs, i) -> rs.getObject(1), id)
                .stream().findFirst().orElse(null);
        if (owner == null || ((Number) owner).longValue() != sellerId) {
            throw Ops.notFound();
        }
        return sellerView(id);
    }

    /** Seller phản hồi (kèm bằng chứng, ví dụ ảnh đóng gói) trước khi Support quyết định; gửi lại thì ghi đè */
    @Transactional
    public Map<String, Object> sellerRespond(long sellerId, String complaintId, String statement, List<MultipartFile> evidence) {
        Map<String, Object> c = lockForSeller(sellerId, complaintId);
        long id = ((Number) c.get("complaint_id")).longValue();
        if (!"NEW".equals(c.get("status"))) {
            throw Ops.conflict("Support has already decided this complaint");
        }
        String text = Ops.required(statement, "statement");
        List<Map<String, Object>> saved = evidence == null || evidence.stream().allMatch(f -> f == null || f.isEmpty())
                ? List.of() : files.save(evidence);
        jdbc.update("""
                update ops.complaint set seller_response = ?, seller_evidence = ?::jsonb, seller_responded_at = now(), updated_at = now()
                where complaint_id = ?""", text, json.writeValueAsString(saved), id);
        return sellerView(id);
    }

    /**
     * Seller xác nhận đã nhận hàng trả (chỉ hàng Mua trên sàn). conditionOk = false (hàng về không đúng / bị tráo) thì chờ Support
     * xem lại (resolveReturn), chưa chuyển hoàn tiền.
     */
    @Transactional
    public Map<String, Object> sellerReceived(long sellerId, String complaintId, Boolean conditionOk, String note) {
        Map<String, Object> c = lockForSeller(sellerId, complaintId);
        long id = ((Number) c.get("complaint_id")).longValue();
        requireSellerReturn(c);
        boolean ok = !Boolean.FALSE.equals(conditionOk);
        String n = ok ? Ops.blankToNull(note) : Ops.required(note, "note");
        jdbc.update("""
                update ops.complaint set returned_at = now(), return_condition_ok = ?, return_received_note = ?,
                       shipped_back_at = coalesce(shipped_back_at, now()), updated_at = now() where complaint_id = ?""", ok, n, id);
        if (ok) {
            // Task Support mở vì Seller im lặng (O01) không còn cần khi Seller đã xác nhận hàng về tốt
            jdbc.update("""
                    update ops.staff_task set status = 'CANCELLED', closed_at = now(), result = 'SELLER_CONFIRMED', lease_expires_at = null
                    where task_type = ? and ref_type = ? and ref_id = ? and status in ('OPEN', 'IN_PROGRESS')""",
                    TaskTypes.RETURN_REVIEW, REF_TYPE, id);
            refundTasks.openEligible(id);
        } else {
            tasks.open(TaskTypes.RETURN_REVIEW, REF_TYPE, id, settings.slaSupport);
        }
        return sellerView(id);
    }

    private static void requireSellerReturn(Map<String, Object> c) {
        if (!"SELLER".equals(c.get("return_to"))) {
            throw Ops.conflict("This return goes to the Luna Cyana warehouse");
        }
        if (!"AWAITING_RETURN".equals(c.get("status"))) {
            throw Ops.conflict("Complaint is not awaiting the return shipment");
        }
        if (c.get("returned_at") != null && !Boolean.FALSE.equals(c.get("return_condition_ok"))) {
            throw Ops.conflict("Return already received");
        }
    }

    /**
     * Support chốt hàng trả về Seller: REFUND (hàng đã về đủ, chuyển Finance hoàn tiền; dùng khi Seller không xác nhận hoặc báo sai lệch
     * mà Support thấy không có cơ sở) hoặc REJECT (hàng trả không đúng, đóng khiếu nại không hoàn, bắt buộc ghi chú).
     */
    @Transactional
    public Map<String, Object> resolveReturn(long staffId, String complaintId, String decision, String note) {
        long id = Ops.parse(Ops.COMPLAINT, complaintId);
        long taskId = tasks.requireHeld(TaskTypes.RETURN_REVIEW, REF_TYPE, id, staffId);
        Map<String, Object> c = lock(id);
        requireSellerReturn(c);
        String d = Ops.oneOf(Ops.required(Ops.upper(decision), "decision"), "decision", List.of("REFUND", "REJECT"));
        String n = Ops.required(note, "note");
        if ("REFUND".equals(d)) {
            jdbc.update("""
                    update ops.complaint set returned_at = coalesce(returned_at, now()), return_condition_ok = true,
                           shipped_back_at = coalesce(shipped_back_at, now()),
                           return_received_note = coalesce(return_received_note || ' | ', '') || 'Support: ' || ?, updated_at = now()
                    where complaint_id = ?""", n, id);
            refundTasks.openEligible(id);
        } else {
            jdbc.update("""
                    update ops.complaint set status = 'REJECTED', closed_at = now(), updated_at = now(),
                           return_received_note = coalesce(return_received_note || ' | ', '') || 'Support: ' || ? where complaint_id = ?""", n, id);
            releaseOrder(((Number) c.get("order_id")).longValue());
        }
        audit.record(staffId, "RETURN_RESOLVED", "COMPLAINT", Ops.id(Ops.COMPLAINT, id), n, null, map("status", "AWAITING_RETURN"),
                map("decision", d));
        tasks.complete(taskId, staffId, d);
        return detail(id);
    }

    // ===================================================================== Khiếu nại GHN (demo)

    private static final Map<String, List<String>> GHN_NEXT = Map.of(
            "FILED", List.of("IN_REVIEW", "APPROVED", "REJECTED"),
            "IN_REVIEW", List.of("APPROVED", "REJECTED"),
            "APPROVED", List.of("PAID"));

    /**
     * Ghi trạng thái hồ sơ bồi thường GHN cho hàng hư do vận chuyển (MVP demo, chưa gọi GHN). PAID: tiền bồi thường thuộc về Seller,
     * cộng vào ví Seller một lần (mục 7.3).
     */
    @Transactional
    public Map<String, Object> updateGhnClaim(long staffId, String complaintId, String status, BigDecimal amount, String note) {
        long id = Ops.parse(Ops.COMPLAINT, complaintId);
        long taskId = tasks.requireHeld(TaskTypes.GHN_CLAIM_REVIEW, GhnClaimTasks.REF_TYPE, id, staffId);
        Map<String, Object> c = lock(id);
        String current = (String) c.get("ghn_claim_status");
        if ("NONE".equals(current)) {
            throw Ops.conflict("This complaint has no GHN claim (not classified as transport damage)");
        }
        String next = Ops.required(Ops.upper(status), "status");
        if (!GHN_NEXT.getOrDefault(current, List.of()).contains(next)) {
            throw Ops.conflict("Cannot move GHN claim from " + current + " to " + next);
        }
        BigDecimal paid = null;
        if ("APPROVED".equals(next) || "PAID".equals(next)) {
            paid = amount != null ? amount : (BigDecimal) c.get("ghn_claim_amount");
            if (paid == null || paid.signum() <= 0) {
                throw Ops.badRequest("amount must be positive");
            }
        }
        jdbc.update("""
                update ops.complaint set ghn_claim_status = ?, ghn_claim_amount = coalesce(?, ghn_claim_amount), ghn_claim_note = coalesce(?, ghn_claim_note),
                       ghn_claim_updated_at = now(), updated_at = now() where complaint_id = ?""", next, paid, Ops.blankToNull(note), id);
        if ("PAID".equals(next) && c.get("ghn_compensated_at") == null && c.get("seller_id") != null) {
            long seller = ((Number) c.get("seller_id")).longValue();
            jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 0, 0) on conflict (user_id) do nothing", seller);
            long wallet = jdbc.queryForObject("select wallet_id from commerce.wallet where user_id = ? for update", Long.class, seller);
            jdbc.update("update commerce.wallet set balance = balance + ? where wallet_id = ?", paid, wallet);
            jdbc.update("insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status) values (?, 'GHN_COMPENSATION', ?, 'SUCCESS')",
                    wallet, paid);
            jdbc.update("update ops.complaint set ghn_compensated_at = now() where complaint_id = ?", id);
        }
        audit.record(staffId, "GHN_CLAIM_UPDATED", "COMPLAINT", Ops.id(Ops.COMPLAINT, id), Ops.blankToNull(note), null,
                map("ghn_claim_status", current), map("ghn_claim_status", next, "amount", paid));
        if ("PAID".equals(next) || "REJECTED".equals(next)) tasks.complete(taskId, staffId, next);
        return detail(id);
    }

    /** Cập nhật trạng thái vận đơn hoàn (chưa nối API GHN cho chiều hoàn: trả trạng thái nội bộ) */
    @Transactional(readOnly = true)
    public Map<String, Object> refreshShipment(String complaintId) {
        return detail(Ops.parse(Ops.COMPLAINT, complaintId));
    }

    private Map<String, Object> lock(long id) {
        List<Map<String, Object>> rows = jdbc.queryForList("select * from ops.complaint where complaint_id = ? for update", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        return rows.get(0);
    }
}
