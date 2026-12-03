package com.nexus.backend.review.repository;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.SqlParameterValue;
import org.springframework.stereotype.Repository;

/**
 * SQL cho API kiểm duyệt sản phẩm của Staff REVIEW (S-05): ghép ops.staff_task (V25) với
 * catalog.product / product_revision / product_review_history (V26, V28). Task = một lượt gửi của hồ sơ;
 * submission_no = số quyết định đã có của sản phẩm + 1.
 */
@Repository
public class StaffReviewRepository {

    /** Ghép task REVIEW với sản phẩm: EDIT đi qua product_revision, CREATE ref trỏ thẳng product. */
    private static final String FROM = """
            from ops.staff_task t
            left join catalog.product_revision r on t.ref_type = 'PRODUCT_REVISION' and r.revision_id = t.ref_id
            join catalog.product p on p.product_id = coalesce(r.product_id, t.ref_id)
            left join catalog.category c on c.category_id = p.category_id
            left join catalog.category c2 on t.ref_type = 'PRODUCT_REVISION'
                 and c2.category_id = nullif(r.payload->>'categoryId', '')::bigint
            left join identity.users au on au.user_id = t.assignee_id
            left join lateral (
                select i.user_id from catalog.inventory i where i.product_id = p.product_id limit 1) inv on true
            left join identity.users su on su.user_id = inv.user_id
            left join lateral (
                select pi.image_url from catalog.product_image pi where pi.product_id = p.product_id
                order by pi.is_primary desc, pi.display_order, pi.image_id limit 1) cov on true""";

    // Tên/danh mục hiển thị là của BẢN GỬI DUYỆT: EDIT lấy từ payload revision (BR-MOD-02), CREATE từ product.
    private static final String QUEUE_COLUMNS = """
            t.task_id, t.task_type, t.ref_type, t.ref_id, t.status, t.assignee_id,
            au.user_name as assignee_name, t.claimed_at, t.lease_expires_at, t.sla_due_at, t.created_at, t.result,
            p.product_id,
            case when t.ref_type = 'PRODUCT_REVISION' then coalesce(r.payload->>'productName', p.product_name)
                 else p.product_name end as product_name,
            coalesce(c2.category_name, c.category_name) as category_name,
            p.sales_channel,
            inv.user_id as seller_id, su.user_name as seller_name, cov.image_url as cover_url,
            (select count(*) from catalog.product_review_history h where h.product_id = p.product_id) as submission_count""";

    /** Một dòng hàng đợi: task + tóm tắt hồ sơ. submission_count = số lượt đã quyết định của sản phẩm. */
    public record QueueRow(Long taskId, String taskType, String refType, Long refId, String status, Long assigneeId,
                           String assigneeName, OffsetDateTime claimedAt, OffsetDateTime leaseExpiresAt,
                           OffsetDateTime slaDueAt, OffsetDateTime createdAt, String result, Long productId,
                           String productName, String categoryName, String salesChannel, Long sellerId,
                           String sellerName, String coverUrl, long submissionCount) {
    }

    private static final RowMapper<QueueRow> QUEUE_MAPPER = StaffReviewRepository::mapQueue;

    /** Một trang task REVIEW theo bộ lọc, cũ nhất trước (FIFO, BR-TASK-04). */
    public List<QueueRow> searchQueue(String status, Long taskIdKeyword, String nameKeyword, String inventoryType,
                                      String taskType, Long assigneeId, int limit, long offset) {
        StringBuilder sql = new StringBuilder("select " + QUEUE_COLUMNS + "\n" + FROM + " where true");
        List<Object> args = new ArrayList<>();
        appendQueueFilters(sql, args, status, taskIdKeyword, nameKeyword, inventoryType, taskType, assigneeId);
        sql.append(" order by t.created_at, t.task_id limit ? offset ?");
        args.add(limit);
        args.add(offset);
        return jdbc.query(sql.toString(), QUEUE_MAPPER, args.toArray());
    }

    public long countQueue(String status, Long taskIdKeyword, String nameKeyword, String inventoryType, String taskType,
                           Long assigneeId) {
        StringBuilder sql = new StringBuilder("select count(*)\n" + FROM + " where true");
        List<Object> args = new ArrayList<>();
        appendQueueFilters(sql, args, status, taskIdKeyword, nameKeyword, inventoryType, taskType, assigneeId);
        Long n = jdbc.queryForObject(sql.toString(), Long.class, args.toArray());
        return n == null ? 0 : n;
    }

    private static void appendQueueFilters(StringBuilder sql, List<Object> args, String status, Long taskIdKeyword,
                                           String nameKeyword, String inventoryType, String taskType, Long assigneeId) {
        sql.append(" and t.queue = 'REVIEW' and t.task_type in ('PRODUCT_REVIEW', 'PRODUCT_REVISION_REVIEW')");
        if (assigneeId != null) {
            sql.append(" and t.assignee_id = ?");
            args.add(assigneeId);
        }
        if (status != null) {
            sql.append(" and t.status = ?");
            args.add(status);
        }
        if (taskIdKeyword != null) {
            sql.append(" and t.task_id = ?");
            args.add(taskIdKeyword);
        }
        if (nameKeyword != null) {
            sql.append(" and (p.product_name ilike ? escape '\\' or r.payload->>'productName' ilike ? escape '\\')");
            args.add(nameKeyword);
            args.add(nameKeyword);
        }
        if (inventoryType != null) {
            sql.append(" and p.sales_channel = ?");
            args.add(inventoryType);
        }
        if (taskType != null) {
            sql.append(" and t.task_type = ?");
            args.add(taskType);
        }
    }

    /** Dòng hàng đợi của đúng một task (mọi trạng thái), dùng cho trang chi tiết hồ sơ. */
    public QueueRow findQueueRow(Long taskId) {
        return jdbc.query("select " + QUEUE_COLUMNS + "\n" + FROM + " where t.task_id = ?", QUEUE_MAPPER, taskId)
                .stream().findFirst().orElse(null);
    }

    /** Ảnh của sản phẩm theo thứ tự hiển thị (ảnh chính trước, khớp FE ProductSnapshot.image_urls). */
    public List<String> imagesOf(Long productId) {
        return jdbc.queryForList("""
                select image_url from catalog.product_image
                where product_id = ?
                order by is_primary desc, display_order, image_id""", String.class, productId);
    }

    /** Dữ liệu đang áp dụng của sản phẩm (bản đang bán với hồ sơ EDIT, bản gửi duyệt với hồ sơ CREATE). */
    public record ProductRow(String name, String categoryName, String brand, String serial, String condition,
                             String description, BigDecimal price, int quantity,Integer shippingWeightGrams,Integer shippingLengthCm,Integer shippingWidthCm,Integer shippingHeightCm) {
        public ProductRow(String name,String categoryName,String brand,String serial,String condition,String description,BigDecimal price,int quantity) {
            this(name,categoryName,brand,serial,condition,description,price,quantity,null,null,null,null);
        }
    }

    public ProductRow productRow(Long productId) {
        return jdbc.query("""
                        select p.product_name, c.category_name, p.product_branch, p.serial_number, p.product_condition,
                               p.description, p.price,
                               coalesce((select sum(i.total_quantity) from catalog.inventory i
                                         where i.product_id = p.product_id), 0),
                               p.shipping_weight_grams,p.shipping_length_cm,p.shipping_width_cm,p.shipping_height_cm
                        from catalog.product p
                        left join catalog.category c on c.category_id = p.category_id
                        where p.product_id = ?""",
                (rs, i) -> new ProductRow(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        rs.getString(5), rs.getString(6), rs.getBigDecimal(7), rs.getInt(8),rs.getObject(9,Integer.class),rs.getObject(10,Integer.class),rs.getObject(11,Integer.class),rs.getObject(12,Integer.class)), productId)
                .stream().findFirst().orElse(null);
    }

    /** Nội dung đề xuất (JSON) của một bản sửa, null nếu không có. */
    public String revisionPayload(Long revisionId) {
        return jdbc.query("select payload::text from catalog.product_revision where revision_id = ?",
                (rs, i) -> rs.getString(1), revisionId).stream().findFirst().orElse(null);
    }

    /** Người bán: tên, điểm uy tín vai trò người bán (identity.reputation_score) và số sản phẩm khác đã được duyệt. */
    public record SellerRow(String name, BigDecimal reputationScore, long approvedProducts) {
    }

    public SellerRow sellerStats(Long sellerId) {
        return jdbc.query("""
                        select u.user_name,
                               (select s.score from identity.reputation_score s where s.user_id = u.user_id and s.role = 'SELLER') as score,
                               (select count(distinct i.product_id)
                                from catalog.inventory i
                                join catalog.product p on p.product_id = i.product_id and p.review_status = 'APPROVED'
                                where i.user_id = u.user_id) as approved_products
                        from identity.users u where u.user_id = ?""",
                (rs, i) -> new SellerRow(rs.getString(1), rs.getBigDecimal(2), rs.getLong(3)), sellerId)
                .stream().findFirst().orElse(null);
    }

    /** Một lượt gửi đã quyết định của hồ sơ (product_review_history, V26 + V28). */
    public record HistoryRow(Long historyId, String decision, String reason, OffsetDateTime decidedAt, Long revisionId,
                             Long taskId, String reviewerName, OffsetDateTime submittedAt) {
    }

    /** Các lượt gửi đã quyết định của sản phẩm, cũ nhất trước; submitted_at của lượt CREATE lấy từ task. */
    public List<HistoryRow> roundsOf(Long productId) {
        return jdbc.query("""
                        select h.history_id, h.decision, h.reason, h.decided_at, h.revision_id, h.task_id,
                               ru.user_name as reviewer_name,
                               coalesce(r.submitted_at, tk.created_at, h.decided_at) as submitted_at
                        from catalog.product_review_history h
                        left join identity.users ru on ru.user_id = h.reviewer_id
                        left join catalog.product_revision r on r.revision_id = h.revision_id
                        left join ops.staff_task tk on tk.task_id = h.task_id
                        where h.product_id = ?
                        order by h.decided_at, h.history_id""",
                (rs, i) -> new HistoryRow(rs.getLong(1), rs.getString(2), rs.getString(3),
                        rs.getObject(4, OffsetDateTime.class), rs.getObject(5, Long.class), rs.getObject(6, Long.class),
                        rs.getString(7), rs.getObject(8, OffsetDateTime.class)), productId);
    }

    /** Ghi quyết định; changed_fields là JSON array tên trường bị đổi (bản sửa) hoặc null. */
    public void insertHistory(Long productId, String decision, String reason, Long reviewerId,
                              OffsetDateTime decidedAt, Long revisionId, Long taskId, String changedFieldsJson) {
        jdbc.update("""
                insert into catalog.product_review_history
                    (product_id, decision, reason, reviewer_id, decided_at, revision_id, task_id, changed_fields)
                values (?, ?, ?, ?, ?, ?, ?, ?::jsonb)""",
                productId, decision, reason, reviewerId, ts(decidedAt), revisionId, taskId, changedFieldsJson);
    }

    /** Một dòng của GET /staff/review/history: quyết định của chính người gọi. */
    public record HistoryItemRow(Long historyId, String decision, String reason, OffsetDateTime decidedAt,
                                 Long revisionId, Long taskId, String changedFieldsJson, Long productId,
                                 String productName, String productBrand, String categoryName, String salesChannel,
                                 Long sellerId, String sellerName, String coverUrl) {
    }

    /** Điều kiện lọc chung của history (viewer luôn là người quyết định). */
    private static void appendHistoryFilters(StringBuilder sql, List<Object> args, Long viewerId,
                                             OffsetDateTime decidedFrom, OffsetDateTime decidedTo, String result,
                                             String taskType, String inventoryType, Long taskIdKeyword,
                                             String textKeyword, Long sellerIdKeyword) {
        sql.append(" and h.reviewer_id = ?");
        args.add(viewerId);
        if (decidedFrom != null) {
            sql.append(" and h.decided_at >= ?");
            args.add(ts(decidedFrom));
        }
        if (decidedTo != null) {
            sql.append(" and h.decided_at < ?");
            args.add(ts(decidedTo));
        }
        if (result != null) {
            sql.append(" and h.decision = ?");
            args.add(result);
        }
        if (taskType != null) {
            // CREATE = quyết định cho chính sản phẩm, EDIT = cho bản sửa
            sql.append(taskType.equals("EDIT") ? " and h.revision_id is not null" : " and h.revision_id is null");
        }
        if (inventoryType != null) {
            sql.append(" and p.sales_channel = ?");
            args.add(inventoryType);
        }
        if (taskIdKeyword != null) {
            sql.append(" and h.task_id = ?");
            args.add(taskIdKeyword);
        }
        if (textKeyword != null) {
            sql.append(" and (p.product_name ilike ? escape '\\' or su.user_name ilike ? escape '\\')");
            args.add(textKeyword);
            args.add(textKeyword);
        }
        if (sellerIdKeyword != null) {
            sql.append(" and inv.user_id = ?");
            args.add(sellerIdKeyword);
        }
    }

    /** Một trang lịch sử duyệt của người gọi, mới nhất trước. */
    public List<HistoryItemRow> searchHistory(Long viewerId, OffsetDateTime decidedFrom, OffsetDateTime decidedTo,
                                              String result, String taskType, String inventoryType,
                                              Long taskIdKeyword, String textKeyword, Long sellerIdKeyword,
                                              int limit, long offset) {
        StringBuilder sql = new StringBuilder("""
                select h.history_id, h.decision, h.reason, h.decided_at, h.revision_id, h.task_id, h.changed_fields,
                       p.product_id, p.product_name, p.product_branch, c.category_name, p.sales_channel,
                       inv.user_id as seller_id, su.user_name as seller_name, cov.image_url as cover_url
                from catalog.product_review_history h
                join catalog.product p on p.product_id = h.product_id
                join ops.staff_task tk on tk.task_id = h.task_id
                left join catalog.category c on c.category_id = p.category_id
                left join lateral (
                    select i.user_id from catalog.inventory i where i.product_id = p.product_id limit 1) inv on true
                left join identity.users su on su.user_id = inv.user_id
                left join lateral (
                    select pi.image_url from catalog.product_image pi where pi.product_id = p.product_id
                    order by pi.is_primary desc, pi.display_order, pi.image_id limit 1) cov on true
                where true""");
        List<Object> args = new ArrayList<>();
        appendHistoryFilters(sql, args, viewerId, decidedFrom, decidedTo, result, taskType, inventoryType,
                taskIdKeyword, textKeyword, sellerIdKeyword);
        sql.append(" order by h.decided_at desc, h.history_id desc limit ? offset ?");
        args.add(limit);
        args.add(offset);
        return jdbc.query(sql.toString(), (rs, i) -> new HistoryItemRow(
                rs.getLong(1), rs.getString(2), rs.getString(3), rs.getObject(4, OffsetDateTime.class),
                rs.getObject(5, Long.class), rs.getLong(6), rs.getString(7), rs.getLong(8), rs.getString(9),
                rs.getString(10), rs.getString(11), rs.getString(12), rs.getObject(13, Long.class),
                rs.getString(14), rs.getString(15)), args.toArray());
    }

    public long countHistory(Long viewerId, OffsetDateTime decidedFrom, OffsetDateTime decidedTo, String result,
                             String taskType, String inventoryType, Long taskIdKeyword, String textKeyword,
                             Long sellerIdKeyword) {
        StringBuilder sql = new StringBuilder("""
                select count(*)
                from catalog.product_review_history h
                join catalog.product p on p.product_id = h.product_id
                join ops.staff_task tk on tk.task_id = h.task_id
                left join lateral (
                    select i.user_id from catalog.inventory i where i.product_id = p.product_id limit 1) inv on true
                left join identity.users su on su.user_id = inv.user_id
                where true""");
        List<Object> args = new ArrayList<>();
        appendHistoryFilters(sql, args, viewerId, decidedFrom, decidedTo, result, taskType, inventoryType,
                taskIdKeyword, textKeyword, sellerIdKeyword);
        Long n = jdbc.queryForObject(sql.toString(), Long.class, args.toArray());
        return n == null ? 0 : n;
    }

    private static QueueRow mapQueue(ResultSet rs, int rowNum) throws SQLException {
        return new QueueRow(rs.getLong("task_id"), rs.getString("task_type"), rs.getString("ref_type"),
                rs.getLong("ref_id"), rs.getString("status"), rs.getObject("assignee_id", Long.class),
                rs.getString("assignee_name"), rs.getObject("claimed_at", OffsetDateTime.class),
                rs.getObject("lease_expires_at", OffsetDateTime.class),
                rs.getObject("sla_due_at", OffsetDateTime.class), rs.getObject("created_at", OffsetDateTime.class),
                rs.getString("result"), rs.getLong("product_id"), rs.getString("product_name"),
                rs.getString("category_name"), rs.getString("sales_channel"), rs.getObject("seller_id", Long.class),
                rs.getString("seller_name"), rs.getString("cover_url"), rs.getLong("submission_count"));
    }

    private static SqlParameterValue ts(OffsetDateTime value) {
        return new SqlParameterValue(Types.TIMESTAMP_WITH_TIMEZONE, value);
    }

    private final JdbcTemplate jdbc;

    public StaffReviewRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }
}
