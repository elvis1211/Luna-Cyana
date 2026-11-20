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
                select o.order_status, (select max(s.delivered_at) from logistics.shipment s where s.order_id = o.order_id) as delivered_at
                from commerce.orders o
                where o.order_id = ? and o.user_id = ?
                  and exists (select 1 from trading.order_product op where op.order_id = o.order_id and op.product_id = ?)
                for update of o""", order, buyerId, product);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        OffsetDateTime delivered = (OffsetDateTime) rows.get(0).get("delivered_at");
        if (delivered == null || !List.of("DELIVERED", "COMPLETED").contains(rows.get(0).get("order_status"))) {
            throw Ops.conflict("Only delivered orders can be returned");
        }
        if (Ops.now().isAfter(delivered.plus(settings.complaintWindow))) {
            throw Ops.conflict("The return window has closed");
        }
        List<Map<String, Object>> saved = files.save(evidence);
        long id;
        try {
            id = jdbc.queryForObject("""
                    insert into ops.complaint (order_id, product_id, buyer_id, reason, statement, seal_intact, evidence, status)
                    values (?, ?, ?, ?, ?, ?, ?::jsonb, 'NEW') returning complaint_id""", Long.class,
                    order, product, buyerId, r, text, !Boolean.FALSE.equals(sealIntact), json.writeValueAsString(saved));
        } catch (DuplicateKeyException ex) {
            throw Ops.conflict("A complaint for this item is already open");
        }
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
                "created_at", "updated_at", "statement", "evidence", "decision", "shipment", "refund", "window_ends_at")) {
            v.put(k, d.get(k));
        }
        return v;
    }

    // ===================================================================== Staff SUPPORT

    private List<Map<String, Object>> rows() {
        return jdbc.query("""
                select c.complaint_id, c.reason, c.status, c.created_at, c.updated_at, p.product_name,
                       coalesce(bp.full_name, bu.user_name) as buyer_name
                from ops.complaint c join catalog.product p on p.product_id = c.product_id
                join identity.users bu on bu.user_id = c.buyer_id left join identity.profile bp on bp.user_id = c.buyer_id
                order by c.created_at desc, c.complaint_id desc""", (rs, i) -> map(
                "complaint_id", Ops.id(Ops.COMPLAINT, rs.getLong("complaint_id")),
                "product_name", rs.getString("product_name"),
                "reason", rs.getString("reason"),
                "buyer_name", rs.getString("buyer_name"),
                "status", rs.getString("status"),
                "created_at", rs.getObject("created_at", OffsetDateTime.class),
                "updated_at", rs.getObject("updated_at", OffsetDateTime.class)));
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
        String st = Ops.oneOf(status, "status", List.of("NEW", "AWAITING_RETURN", "REJECTED", "REFUNDED"));
        String keyword = Ops.blankToNull(q);
        List<Map<String, Object>> base = rows().stream()
                .filter(c -> Ops.matches(keyword, (String) c.get("product_name"), (String) c.get("buyer_name"), (String) c.get("complaint_id"))).toList();
        Map<String, Object> counts = new LinkedHashMap<>();
        for (String s : List.of("NEW", "AWAITING_RETURN", "REJECTED", "REFUNDED")) {
            counts.put(s, base.stream().filter(c -> s.equals(c.get("status"))).count());
        }
        return map("data", base.stream().filter(c -> st == null || st.equals(c.get("status"))).toList(), "counts", counts);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> detail(String complaintId) {
        return detail(Ops.parse(Ops.COMPLAINT, complaintId));
    }

    Map<String, Object> detail(long id) {
        List<Map<String, Object>> found = jdbc.queryForList("""
                select c.*, p.product_name, coalesce(bp.full_name, bu.user_name) as buyer_name, o.shipping_fee, op.unit_price,
                       coalesce(dp.full_name, du.user_name) as decided_by_name,
                       (select max(s.delivered_at) from logistics.shipment s where s.order_id = c.order_id) as delivered_at,
                       (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                        order by i.is_primary desc, i.display_order, i.image_id limit 1) as image_url
                from ops.complaint c join catalog.product p on p.product_id = c.product_id
                join identity.users bu on bu.user_id = c.buyer_id left join identity.profile bp on bp.user_id = c.buyer_id
                join commerce.orders o on o.order_id = c.order_id
                left join trading.order_product op on op.order_id = c.order_id and op.product_id = c.product_id
                left join identity.users du on du.user_id = c.decision_by left join identity.profile dp on dp.user_id = c.decision_by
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
        BigDecimal shipping = c.get("shipping_fee") == null ? BigDecimal.ZERO : (BigDecimal) c.get("shipping_fee");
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
        d.put("decision", decision);
        d.put("shipment", shipment(id));
        d.put("refund", map("hammer_price", price, "shipping_fee", shipping, "storage_fee", BigDecimal.ZERO,
                "total", price.add(shipping), "method", "Hoàn vào ví Nexus"));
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

    /** Chấp nhận: tạo vận đơn hoàn và kiện chờ kho nhận; người gọi phải giữ task SUPPORT_REQUEST */
    @Transactional
    public Map<String, Object> accept(long staffId, String complaintId, String note) {
        long id = Ops.parse(Ops.COMPLAINT, complaintId);
        long taskId = tasks.requireHeld(TaskTypes.SUPPORT_REQUEST, REF_TYPE, id, staffId);
        Map<String, Object> c = lock(id);
        if (!"NEW".equals(c.get("status"))) {
            throw Ops.conflict("Complaint already decided");
        }
        String n = Ops.required(note, "note");
        String seal = jdbc.queryForList("select seal_code from ops.outbound_package where order_id = ?", String.class, c.get("order_id"))
                .stream().findFirst().orElse("TAG-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        jdbc.update("update ops.complaint set status = 'AWAITING_RETURN', decision_by = ?, decision_at = now(), decision_note = ?, updated_at = now() where complaint_id = ?",
                staffId, n, id);
        jdbc.update("insert into ops.return_package (complaint_id, stage, expected_tag, tracking_code) values (?, 'AWAITING', ?, ?)",
                id, seal, "GHNRT" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        tasks.complete(taskId, staffId, "ACCEPTED");
        audit.record(staffId, "COMPLAINT_ACCEPTED", "COMPLAINT", Ops.id(Ops.COMPLAINT, id), n, null, map("status", "NEW"), map("status", "AWAITING_RETURN"));
        return detail(id);
    }

    /** Từ chối (bắt buộc lý do): khoản giải ngân của đơn được xét lại điều kiện */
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
        jdbc.update("""
                update commerce.payout set status = 'NOT_ELIGIBLE', hold_reason = null
                where order_id = ? and status = 'ON_HOLD' and hold_reason = 'Đơn đang có khiếu nại'
                  and not exists (select 1 from ops.complaint x where x.order_id = commerce.payout.order_id and x.status in ('NEW', 'AWAITING_RETURN'))""",
                c.get("order_id"));
        tasks.complete(taskId, staffId, "REJECTED");
        audit.record(staffId, "COMPLAINT_REJECTED", "COMPLAINT", Ops.id(Ops.COMPLAINT, id), why, null, map("status", "NEW"), map("status", "REJECTED"));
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
