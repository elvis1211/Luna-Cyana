package com.nexus.backend.staffops.warehouse;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.AuditAction;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsFiles;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

/**
 * Kho & vận hành của nhóm OPERATIONS (SCRUM-555): nhập kho hàng ký gửi Premium, xuất kho đơn đã thanh toán,
 * kiểm tra hàng hoàn theo khiếu nại, giá trị bảo hiểm hiện vật. Mọi thay đổi ghi audit cùng transaction.
 * Nhập kho / xuất kho đi qua task (INBOUND_RECEIVE, OUTBOUND_DISPATCH): người gọi phải giữ task (Sprint 5 mục 6).
 */
@Service
public class StaffWarehouseService {
    @org.springframework.beans.factory.annotation.Autowired
    private com.nexus.backend.staffops.finance.RefundTasks refundTasks;

    private static final List<String> PHOTO_SLOTS = List.of("front", "seal", "back", "item");

    private final JdbcTemplate jdbc;
    private final OpsTasks tasks;
    private final StaffTaskService taskService;
    private final AuditService audit;
    private final OpsFiles files;
    private final OpsSettings settings;
    private final WarehouseMapService slots;
    private final com.nexus.backend.payment.service.GhnService ghn;
    private final ObjectMapper json = new ObjectMapper();

    public StaffWarehouseService(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, OpsTasks tasks, StaffTaskService taskService, AuditService audit,
                                 OpsFiles files, OpsSettings settings, WarehouseMapService slots,
                                 com.nexus.backend.payment.service.GhnService ghn) {
        this.jdbc = opsJdbc.template();
        this.tasks = tasks;
        this.taskService = taskService;
        this.audit = audit;
        this.files = files;
        this.settings = settings;
        this.slots = slots;
        this.ghn = ghn;
    }

    // ===================================================================== dashboard

    @Transactional(readOnly = true)
    public Map<String, Object> dashboard(String q, Integer page, Integer size) {
        int p = Ops.page(page);
        int sz = Ops.size(size);
        String keyword = Ops.blankToNull(q);
        OffsetDateTime today = Ops.startOfTodayVn();
        List<Map<String, Object>> inbound = inboundRows();
        List<Map<String, Object>> vault = vaultItems();
        long returnsAwaiting = jdbc.queryForObject("select count(*) from ops.return_package where stage <> 'COMPLETED'", Long.class);
        long outboundReady = jdbc.queryForObject("select count(*) from ops.outbound_package where status in ('PACKING', 'READY')", Long.class);
        // Việc kho hoàn tất từ 0 giờ hôm nay (giờ Việt Nam): nhập kiện ký gửi, bàn giao GHN cho người mua,
        // kiểm tra xong hàng người mua trả, bàn giao GHN trả hàng ký gửi về Seller
        Map<String, Object> doneBreakdown = jdbc.queryForMap("""
                select (select count(*) from ops.inbound_order where received_at >= ?) as inbound_received,
                       (select count(*) from ops.outbound_package where handed_over_at >= ?) as outbound_handed_over,
                       (select count(*) from ops.return_package where completed_at >= ?) as buyer_returns_checked,
                       (select count(*) from ops.consignment_return where handed_over_at >= ?) as consignment_returns_handed_over""",
                today, today, today, today);
        long doneToday = doneBreakdown.values().stream().mapToLong(v -> ((Number) v).longValue()).sum();
        List<Map<String, Object>> pending = new ArrayList<>();
        for (Map<String, Object> o : inbound) {
            if (!"RECEIVED".equals(o.get("status"))) {
                pending.add(map("package_id", o.get("order_id"), "item_name", o.get("item_name"), "item_detail", o.get("item_detail"),
                        "image_url", o.get("image_url"), "owner_name", o.get("sender_name"),
                        "owner_note", "ISSUE".equals(o.get("status")) ? "Đã báo sai lệch, chờ người gửi phản hồi" : "Ký gửi Premium chờ nhập kho",
                        "priority", "ISSUE".equals(o.get("status")) ? "ISSUE" : "NORMAL"));
            }
        }
        for (Map<String, Object> r : returnRows()) {
            if (!"COMPLETED".equals(r.get("stage"))) {
                pending.add(map("package_id", r.get("return_id"), "item_name", r.get("item_name"), "item_detail", r.get("category"),
                        "image_url", r.get("image_url"), "owner_name", r.get("buyer_name"), "owner_note", "Hàng hoàn theo khiếu nại",
                        "priority", "SUSPECTED".equals(r.get("check")) ? "ISSUE" : "NORMAL"));
            }
        }
        List<Map<String, Object>> filtered = pending.stream()
                .filter(m -> Ops.matches(keyword, (String) m.get("item_name"), (String) m.get("owner_name"))).toList();
        List<Map<String, Object>> handovers = new ArrayList<>();
        if (outboundReady > 0) {
            handovers.add(map("run_id", "GHN-" + OffsetDateTime.now(Ops.VN).toLocalDate(), "carrier", "GHN", "time", "Trong ngày",
                    "detail", outboundReady + " kiện chờ bàn giao", "package_count", outboundReady, "vip", false,
                    "status", "WAITING_OTP", "note", "Ký biên bản bàn giao ở màn Xuất kho"));
        }
        String warehouse = jdbc.queryForList("select warehouse_name from catalog.warehouse order by warehouse_id limit 1", String.class)
                .stream().findFirst().orElse("Kho trung tâm");
        BigDecimal insured = vault.stream().map(v -> (BigDecimal) v.get("insured_value")).reduce(BigDecimal.ZERO, BigDecimal::add);
        return map(
                "shift", map("warehouse_name", warehouse, "shift_name", "Hôm nay", "synced_at", Ops.now()),
                "kpis", map(
                        "inbound_waiting", inbound.stream().filter(o -> WAITING.contains((String) o.get("status"))).count(),
                        "inbound_vip", 0,
                        "inbound_returns", returnsAwaiting,
                        "stored_items", vault.size(),
                        "insured_value", insured,
                        "outbound_waiting", outboundReady,
                        "outbound_note", outboundReady == 0 ? "Không có kiện chờ xuất" : "Chờ bàn giao cho GHN",
                        "done_today", doneToday,
                        "done_today_breakdown", doneBreakdown,
                        "daily_target", settings.warehouseDailyTarget),
                "pending", Ops.slice(filtered, p, sz),
                "pending_total", filtered.size(),
                "handovers", handovers,
                // Cảm biến kho / RFID chưa có nguồn dữ liệu thật: trả giá trị trung tính, liệt kê trong unavailable_fields
                "vault", map("zones", List.of(), "inert_gas_ok", true, "inert_gas_stability", 0),
                "rfid", map("device", "—", "gate", "—", "battery", 0, "ready", false),
                "unavailable_fields", List.of("vault.zones", "vault.inert_gas_ok", "vault.inert_gas_stability", "rfid", "kpis.inbound_vip"));
    }

    // ===================================================================== nhập kho

    private List<Map<String, Object>> inboundRows() {
        return jdbc.query("""
                select o.inbound_id, o.created_at, o.status, o.method, o.tracking_code, o.arrived_at, c.consignment_id, p.product_name,
                       p.product_condition, cat.category_name, coalesce(sp.full_name, su.user_name) as sender_name,
                       coalesce(sp.phone_number, su.phone_number) as sender_phone,
                       coalesce(pp.assessed_market_value, p.price) as estimated_value,
                       (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                        order by i.is_primary desc, i.display_order, i.image_id limit 1) as image_url
                from ops.inbound_order o
                join ops.consignment c on c.consignment_id = o.consignment_id
                join catalog.product p on p.product_id = c.product_id
                join catalog.category cat on cat.category_id = p.category_id
                join identity.users su on su.user_id = c.seller_id
                left join identity.profile sp on sp.user_id = c.seller_id
                left join lateral (select assessed_market_value from ops.consignment_proposal x
                                   where x.consignment_id = c.consignment_id and x.status = 'ACCEPTED' order by version desc limit 1) pp on true
                order by o.created_at desc, o.inbound_id desc""", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            String status = rs.getString("status");
            m.put("order_id", Ops.id(Ops.INBOUND, rs.getLong("inbound_id")));
            m.put("created_at", rs.getObject("created_at", OffsetDateTime.class));
            m.put("item_name", rs.getString("product_name"));
            m.put("item_detail", rs.getString("category_name") + (rs.getString("product_condition") == null ? "" : " · " + rs.getString("product_condition")));
            m.put("image_url", rs.getString("image_url"));
            m.put("sender_name", rs.getString("sender_name"));
            m.put("sender_phone", Ops.maskPhone(rs.getString("sender_phone")));
            m.put("sender_note", "Ký gửi " + Ops.id(Ops.CONSIGNMENT, rs.getLong("consignment_id")));
            m.put("method", rs.getString("method"));
            m.put("tracking_code", rs.getString("tracking_code"));
            m.put("method_note", "CARRIER".equals(rs.getString("method")) ? "Gửi qua đơn vị vận chuyển" : "Người gửi mang tới kho");
            m.put("estimated_value", rs.getBigDecimal("estimated_value"));
            m.put("handling_note", "Hàng ký gửi Premium, kiểm niêm phong khi mở kiện");
            m.put("status", status);
            m.put("status_note", switch (status) {
                case "RECEIVED" -> "Đã nhập kho";
                case "ISSUE" -> "Đã báo sai lệch";
                case "ARRIVED" -> "GHN đã giao tới kho, chờ nhận";
                default -> "Đang vận chuyển về kho";
            });
            return m;
        });
    }

    @Transactional(readOnly = true)
    public Map<String, Object> inboundList(String status, String q, String method, String range, Integer page, Integer size) {
        String st = Ops.oneOf(status, "status", List.of("IN_TRANSIT", "ARRIVED", "RECEIVED", "ISSUE"));
        String me = Ops.oneOf(method, "method", List.of("CARRIER", "DROP_OFF"));
        String rg = Ops.oneOf(range == null ? "ALL" : range, "range", List.of("TODAY", "7D", "30D", "ALL"));
        int p = Ops.page(page);
        int sz = Ops.size(size);
        String keyword = Ops.blankToNull(q);
        OffsetDateTime since = switch (rg) {
            case "TODAY" -> Ops.startOfTodayVn();
            case "7D" -> Ops.now().minusDays(7);
            case "30D" -> Ops.now().minusDays(30);
            default -> null;
        };
        List<Map<String, Object>> base = inboundRows().stream()
                .filter(o -> Ops.matches(keyword, (String) o.get("item_name"), (String) o.get("sender_name"), (String) o.get("tracking_code"),
                        (String) o.get("order_id")))
                .filter(o -> me == null || me.equals(o.get("method")))
                .filter(o -> since == null || !((OffsetDateTime) o.get("created_at")).isBefore(since))
                .toList();
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("ALL", base.size());
        for (String s : List.of("IN_TRANSIT", "ARRIVED", "RECEIVED", "ISSUE")) {
            counts.put(s, base.stream().filter(o -> s.equals(o.get("status"))).count());
        }
        List<Map<String, Object>> rows = base.stream().filter(o -> st == null || st.equals(o.get("status"))).toList();
        List<Map<String, Object>> waiting = base.stream().filter(o -> WAITING.contains((String) o.get("status"))).toList();
        return map("data", Ops.slice(rows, p, sz), "pagination", Ops.pagination(p, sz, rows.size()), "counts", counts,
                "summary", map("pending_items", waiting.size(),
                        "pending_value", waiting.stream().map(o -> (BigDecimal) o.get("estimated_value")).reduce(BigDecimal.ZERO, BigDecimal::add),
                        "hub_name", jdbc.queryForList("select warehouse_name from catalog.warehouse order by warehouse_id limit 1", String.class)
                                .stream().findFirst().orElse("Kho trung tâm"),
                        "synced_at", Ops.now()));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> receiveDetail(String orderId) {
        long id = Ops.parse(Ops.INBOUND, orderId);
        Map<String, Object> order = inboundRows().stream().filter(o -> Ops.id(Ops.INBOUND, id).equals(o.get("order_id")))
                .findFirst().orElseThrow(Ops::notFound);
        Map<String, Object> o = jdbc.queryForMap("""
                select o.*, w.warehouse_name, coalesce(rp.full_name, ru.user_name) as received_name, coalesce(ip.full_name, iu.user_name) as issue_name
                from ops.inbound_order o left join catalog.warehouse w on w.warehouse_id = o.warehouse_id
                left join identity.users ru on ru.user_id = o.received_by left join identity.profile rp on rp.user_id = o.received_by
                left join identity.users iu on iu.user_id = o.issue_reported_by left join identity.profile ip on ip.user_id = o.issue_reported_by
                where o.inbound_id = ?""", id);
        // Vị trí gợi ý = ô trống trong sơ đồ kho vừa với cân nặng khai báo (đồ nặng để dưới, đồ nhẹ để trên)
        List<Map<String, Object>> locations = slots.receiveSuggestions(
                o.get("warehouse_id") == null ? null : ((Number) o.get("warehouse_id")).longValue(), (BigDecimal) o.get("declared_weight_kg"));
        return map(
                "order", order,
                "declared_weight_kg", o.get("declared_weight_kg"),
                "seal_code", o.get("seal_code"),
                "sender_tier", null,
                "station_name", o.get("warehouse_name") == null ? "Kho trung tâm" : o.get("warehouse_name"),
                "weight_tolerance_kg", settings.weightTolerance,
                "locations", locations,
                "receipt", o.get("received_at") == null ? null : map("location_name", o.get("location_id"), "received_at", o.get("received_at"),
                        "received_by", o.get("received_name"), "note", o.get("receive_note") == null ? "" : o.get("receive_note")),
                "issue", o.get("issue_reported_at") == null ? null : map("type", o.get("issue_type"), "reason", o.get("issue_reason"),
                        "reported_at", o.get("issue_reported_at"), "reported_by", o.get("issue_name")));
    }

    /** Kiện chờ Operations nhận: đang vận chuyển, hoặc GHN đã giao tới kho */
    static final List<String> WAITING = List.of("IN_TRANSIT", "ARRIVED");

    /**
     * GHN demo (đặc tả v0.8 mục 7.1): Operations ghi nhận GHN đã lấy hàng và giao kiện ký gửi tới kho.
     * Không cần giữ task; chỉ chuyển IN_TRANSIT sang ARRIVED. Dùng được cả khi đã cấu hình token GHN: chiều gửi hàng
     * về kho chưa tạo vận đơn GHN thật và chưa có webhook GHN, nên không có nguồn nào khác báo hàng đã tới kho.
     */
    @Transactional
    public Map<String, Object> ghnDemoArrived(long staffId, String orderId) {
        long id = Ops.parse(Ops.INBOUND, orderId);
        Map<String, Object> o = lockInbound(id);
        if (!"IN_TRANSIT".equals(o.get("status"))) {
            throw Ops.conflict("Inbound order is not in transit");
        }
        jdbc.update("""
                update ops.inbound_order set status = 'ARRIVED', picked_up_at = coalesce(picked_up_at, now()), arrived_at = now()
                where inbound_id = ?""", id);
        audit.record(staffId, "INBOUND_GHN_DEMO_ARRIVED", "INBOUND", Ops.id(Ops.INBOUND, id), null, null,
                map("status", "IN_TRANSIT"), map("status", "ARRIVED"));
        return receiveDetail(Ops.id(Ops.INBOUND, id));
    }

    /** Checklist 4 mục khi nhận hàng Premium (đặc tả v0.8 mục 5.6): chỉ cần một mục là sai khác đáng kể */
    public static final List<String> CHECKLIST = List.of("wrong_product", "missing_accessories", "undisclosed_damage", "suspected_counterfeit");

    /**
     * Nhận kiện: 4 ảnh khui kiện bắt buộc, cân lệch quá sai số phải báo sai lệch thay vì nhận. Không còn bước nhập vị trí kho
     * thủ công (v0.8 mục 5.4; location_id tuỳ chọn). Operations tick checklist 4 mục và ghi chú, không kết luận:
     * có mục nào được tick thì hồ sơ DISCREPANCY (dừng xếp lịch); dù khớp hay không, hệ thống mở task AUCTION
     * "Kiểm tra hàng Premium" hạn 1 ngày làm việc (BR-APP-01).
     */
    @Transactional
    public Map<String, Object> receive(long staffId, String orderId, BigDecimal measuredWeight, Boolean boxIntact, Boolean sealIntact,
                                       String locationId, String note, Map<String, MultipartFile> photos) {
        return receive(staffId, orderId, measuredWeight, boxIntact, sealIntact, locationId, note, photos, Map.of());
    }

    @Transactional
    public Map<String, Object> receive(long staffId, String orderId, BigDecimal measuredWeight, Boolean boxIntact, Boolean sealIntact,
                                       String locationId, String note, Map<String, MultipartFile> photos, Map<String, Boolean> checklist) {
        long id = Ops.parse(Ops.INBOUND, orderId);
        long taskId = tasks.requireHeld(TaskTypes.INBOUND_RECEIVE, "INBOUND", id, staffId);
        Map<String, Object> o = lockInbound(id);
        if (!WAITING.contains((String) o.get("status"))) {
            throw Ops.conflict("Inbound order is not waiting to be received");
        }
        if (measuredWeight == null || measuredWeight.signum() <= 0) {
            throw Ops.badRequest("measured_weight_kg must be positive");
        }
        if (!Boolean.TRUE.equals(boxIntact) || !Boolean.TRUE.equals(sealIntact)) {
            throw Ops.badRequest("Box or seal not intact: report an issue instead of receiving");
        }
        BigDecimal declared = (BigDecimal) o.get("declared_weight_kg");
        // Không có khối lượng khai báo (trống hoặc 0): ghi theo số Operations cân, không so khớp
        if (declared != null && declared.signum() > 0 && measuredWeight.subtract(declared).abs().compareTo(settings.weightTolerance) > 0) {
            throw Ops.badRequest("Weight differs from the declaration beyond tolerance: report WEIGHT_MISMATCH");
        }
        String location = Ops.blankToNull(locationId);
        Map<String, Object> ticks = new java.util.LinkedHashMap<>();
        for (String item : CHECKLIST) {
            ticks.put(item, checklist != null && Boolean.TRUE.equals(checklist.get(item)));
        }
        boolean discrepancy = ticks.containsValue(Boolean.TRUE);
        if (discrepancy && Ops.blankToNull(note) == null) {
            throw Ops.badRequest("note is required when a checklist item is ticked");
        }
        List<MultipartFile> ordered = new ArrayList<>();
        for (String slot : PHOTO_SLOTS) {
            MultipartFile f = photos.get("photo_" + slot);
            if (f == null || f.isEmpty()) {
                throw Ops.badRequest("photo_" + slot + " is required");
            }
            ordered.add(f);
        }
        List<Map<String, Object>> saved = files.save(ordered);
        for (int i = 0; i < saved.size(); i++) {
            saved.get(i).put("slot", PHOTO_SLOTS.get(i).toUpperCase());
        }
        jdbc.update("""
                update ops.inbound_order set status = 'RECEIVED', measured_weight_kg = ?, box_intact = true, seal_intact = true,
                       location_id = ?, receive_note = ?, photos = ?::jsonb, checklist = ?::jsonb, received_at = now(), received_by = ?
                where inbound_id = ?""",
                measuredWeight, location, Ops.blankToNull(note), json.writeValueAsString(saved), json.writeValueAsString(ticks), staffId, id);
        Long warehouseId = o.get("warehouse_id") == null ? null : ((Number) o.get("warehouse_id")).longValue();
        if (slots.isSlot(warehouseId, location)) {
            // Chọn ô trong sơ đồ: kiểm tra sức chịu tải bằng số vừa cân
            slots.place(staffId, id, location, measuredWeight);
        }
        long consignmentId = ((Number) o.get("consignment_id")).longValue();
        jdbc.update("update ops.consignment set status = ?, updated_at = now() where consignment_id = ?",
                discrepancy ? "DISCREPANCY" : "RECEIVED", consignmentId);
        tasks.complete(taskId, staffId, discrepancy ? "RECEIVED_WITH_DISCREPANCY" : "RECEIVED");
        openPremiumCheck(consignmentId);
        audit.record(staffId, AuditAction.INBOUND_RECEIVED, "INBOUND", Ops.id(Ops.INBOUND, id), null,
                map("photos", saved), map("status", o.get("status")), map("status", "RECEIVED", "location_id", location, "measured_weight_kg", measuredWeight));
        return receiveDetail(Ops.id(Ops.INBOUND, id));
    }

    /** Báo sai lệch / vỡ hỏng: kiện không được nhập, hồ sơ ký gửi chuyển DISCREPANCY chờ seller phản hồi */
    @Transactional
    public Map<String, Object> reportIssue(long staffId, String orderId, String type, String reason, BigDecimal measuredWeight) {
        long id = Ops.parse(Ops.INBOUND, orderId);
        long taskId = tasks.requireHeld(TaskTypes.INBOUND_RECEIVE, "INBOUND", id, staffId);
        Map<String, Object> o = lockInbound(id);
        if (!WAITING.contains((String) o.get("status"))) {
            throw Ops.conflict("Inbound order is not waiting to be received");
        }
        String t = Ops.oneOf(Ops.required(type, "type"), "type", List.of("DAMAGED", "SEAL_BROKEN", "WEIGHT_MISMATCH", "OTHER"));
        String why = Ops.required(reason, "reason");
        jdbc.update("""
                update ops.inbound_order set status = 'ISSUE', issue_type = ?, issue_reason = ?, measured_weight_kg = ?,
                       issue_reported_at = now(), issue_reported_by = ? where inbound_id = ?""", t, why, measuredWeight, staffId, id);
        jdbc.update("update ops.consignment set status = 'DISCREPANCY', updated_at = now() where consignment_id = ?", o.get("consignment_id"));
        tasks.complete(taskId, staffId, "ISSUE");
        openPremiumCheck(((Number) o.get("consignment_id")).longValue());
        audit.record(staffId, AuditAction.INBOUND_DISCREPANCY, "INBOUND", Ops.id(Ops.INBOUND, id), why, null,
                map("status", o.get("status")), map("status", "ISSUE", "type", t));
        return receiveDetail(Ops.id(Ops.INBOUND, id));
    }

    /** Task AUCTION "Kiểm tra hàng Premium", hạn 1 ngày làm việc kể từ khi Operations nhận hàng (BR-APP-01) */
    private void openPremiumCheck(long consignmentId) {
        tasks.open(TaskTypes.PREMIUM_CHECK, "CONSIGNMENT", consignmentId, Ops.workingDays(settings.premiumCheckWorkingDays));
    }

    // ------------------------------------------------------------------ trả hàng Premium về Seller

    /** Phiếu trả hàng về Seller (rút sau khi tới kho, bị từ chối, không tái đấu giá); Seller chịu phí ship */
    @Transactional(readOnly = true)
    public Map<String, Object> consignmentReturns(String status) {
        String st = Ops.oneOf(status, "status", List.of("PENDING", "HANDED_OVER", "DELIVERED", "RECEIVED"));
        List<Map<String, Object>> data = jdbc.query("""
                select r.*, c.service_type, p.product_name, coalesce(pr.full_name, u.user_name) as seller_name
                from ops.consignment_return r join ops.consignment c on c.consignment_id = r.consignment_id
                join catalog.product p on p.product_id = c.product_id
                join identity.users u on u.user_id = c.seller_id left join identity.profile pr on pr.user_id = c.seller_id
                where (?::text is null or r.status = ?) order by r.created_at, r.return_id""", (rs, i) -> map(
                "return_id", Ops.id("CRT", rs.getLong("return_id")),
                "consignment_id", Ops.id(Ops.CONSIGNMENT, rs.getLong("consignment_id")),
                "product_name", rs.getString("product_name"),
                "seller_name", rs.getString("seller_name"),
                "reason", rs.getString("reason"),
                "shipping_paid_by", rs.getString("shipping_paid_by"),
                "status", rs.getString("status"),
                "tracking_code", rs.getString("tracking_code"),
                "created_at", rs.getObject("created_at", java.time.OffsetDateTime.class),
                "handed_over_at", rs.getObject("handed_over_at", java.time.OffsetDateTime.class),
                "delivered_at", rs.getObject("delivered_at", java.time.OffsetDateTime.class),
                "received_at", rs.getObject("received_at", java.time.OffsetDateTime.class)), st, st);
        return map("data", data);
    }

    /**
     * GHN demo: ghi nhận GHN đã giao hàng trả về tới Seller (HANDED_OVER -> DELIVERED). Chưa có webhook GHN cho chiều trả hàng
     * nên Operations ghi tay, giống các sự kiện GHN demo khác. Seller vẫn tự xác nhận đã nhận để đóng đơn.
     */
    @Transactional
    public Map<String, Object> ghnDemoReturnDelivered(long staffId, String returnId) {
        long id = Ops.parse("CRT", returnId);
        int updated = jdbc.update(
                "update ops.consignment_return set status = 'DELIVERED', delivered_at = now() where return_id = ? and status = 'HANDED_OVER'", id);
        if (updated == 0) {
            throw Ops.conflict("Return is not handed over to the carrier");
        }
        audit.record(staffId, "CONSIGNMENT_RETURN_DELIVERED", "CONSIGNMENT_RETURN", Ops.id("CRT", id), null, null,
                map("status", "HANDED_OVER"), map("status", "DELIVERED"));
        return consignmentReturns(null);
    }

    /** Bàn giao hàng trả về Seller cho GHN (phải giữ task CONSIGNMENT_RETURN) */
    @Transactional
    public Map<String, Object> handOverReturn(long staffId, String returnId, String trackingCode, String note) {
        long id = Ops.parse("CRT", returnId);
        long taskId = tasks.requireHeld(TaskTypes.CONSIGNMENT_RETURN, "CONSIGNMENT_RETURN", id, staffId);
        // Mã vận đơn do GHN tạo khi bàn giao (giống đơn Mua trên sàn), Operations không tự nhập; trackingCode cũ bỏ qua
        String tracking = createReturnWaybill(id);
        int updated = jdbc.update("""
                update ops.consignment_return set status = 'HANDED_OVER', tracking_code = ?, note = ?, handed_over_at = now(), handed_over_by = ?
                where return_id = ? and status = 'PENDING'""", tracking, Ops.blankToNull(note), staffId, id);
        if (updated == 0) {
            throw Ops.conflict("Return is not pending");
        }
        tasks.complete(taskId, staffId, "HANDED_OVER");
        audit.record(staffId, "CONSIGNMENT_RETURN_HANDED_OVER", "CONSIGNMENT_RETURN", Ops.id("CRT", id), Ops.blankToNull(note), null,
                map("status", "PENDING"), map("status", "HANDED_OVER", "tracking_code", tracking));
        return consignmentReturns(null);
    }

    /**
     * Tạo vận đơn GHN cho phiếu trả: lấy hàng ở kho đang giữ hiện vật, giao tới địa chỉ mặc định của Seller, không thu COD.
     * Khai giá theo giá trị bảo hiểm của hiện vật (điều chỉnh của kho, giá thị trường bộ phận đấu giá thẩm định, hoặc giá sản phẩm).
     */
    private String createReturnWaybill(long returnId) {
        Map<String, Object> r = jdbc.queryForList("""
                select r.status, c.seller_id, p.product_id, p.product_name, i.inventory_id,
                       coalesce(i.insured_value,
                                (select pp.assessed_market_value from ops.consignment_proposal pp
                                 where pp.consignment_id = c.consignment_id and pp.status = 'ACCEPTED' order by pp.version desc limit 1),
                                p.price, 0) as insured_value
                from ops.consignment_return r join ops.consignment c on c.consignment_id = r.consignment_id
                join catalog.product p on p.product_id = c.product_id
                left join catalog.inventory i on i.product_id = p.product_id and i.user_id = c.seller_id
                where r.return_id = ? order by i.inventory_id limit 1""", returnId).stream().findFirst().orElseThrow(Ops::notFound);
        if (!"PENDING".equals(r.get("status"))) {
            throw Ops.conflict("Return is not pending");
        }
        if (r.get("inventory_id") == null) {
            throw Ops.conflict("The returned item has no warehouse stock record");
        }
        long sellerId = ((Number) r.get("seller_id")).longValue();
        Map<String, Object> a = jdbc.queryForList("""
                select receiver_name, receiver_phone, street_detail, province, district, ward from identity.user_address
                where user_id = ? and status = 'ACTIVE' order by is_default desc, address_id limit 1""", sellerId).stream().findFirst()
                .orElseThrow(() -> Ops.badRequest("Seller has no delivery address for the return"));
        var address = new com.nexus.backend.payment.dto.CheckoutModels.Address(
                (String) a.get("receiver_name"), (String) a.get("receiver_phone"), (String) a.get("street_detail"),
                (String) a.get("province"), (String) a.get("district"), (String) a.get("ward")).normalized();
        var line = new com.nexus.backend.payment.service.GhnService.Line(((Number) r.get("product_id")).longValue(),
                (String) r.get("product_name"), ((BigDecimal) r.get("insured_value")).setScale(0, java.math.RoundingMode.HALF_UP), 1,
                ((Number) r.get("inventory_id")).longValue());
        return ghn.createReturnWaybill(returnId, address, line).trackingCode();
    }

    private Map<String, Object> lockInbound(long id) {
        List<Map<String, Object>> rows = jdbc.queryForList("select * from ops.inbound_order where inbound_id = ? for update", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        return rows.get(0);
    }

    // ===================================================================== xuất kho

    private List<Map<String, Object>> outboundRows() {
        return jdbc.query("""
                select ob.*, o.total_amount, o.order_status, a.receiver_name, a.receiver_phone,
                       (select max(s.delivered_at) from logistics.shipment s where s.order_id = ob.order_id) as delivered_at,
                       concat_ws(', ', a.street_detail, a.ward, a.district, a.province) as address,
                       coalesce(ob.tracking_code, (select s.tracking_number from logistics.shipment s where s.order_id = ob.order_id
                                                   order by s.shipment_id desc limit 1)) as tracking,
                       (select p.product_name from trading.order_product op join catalog.product p on p.product_id = op.product_id
                        where op.order_id = ob.order_id order by op.order_product_id limit 1) as item_name,
                       (select count(*) from trading.order_product op where op.order_id = ob.order_id) as item_count,
                       (select i.image_url from trading.order_product op join catalog.product_image i on i.product_id = op.product_id
                        where op.order_id = ob.order_id order by op.order_product_id, i.is_primary desc, i.display_order limit 1) as image_url
                from ops.outbound_package ob
                join commerce.orders o on o.order_id = ob.order_id
                left join identity.user_address a on a.address_id = o.address_id
                order by ob.created_at desc, ob.outbound_id desc""", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            long count = rs.getLong("item_count");
            m.put("order_id", Ops.id(Ops.OUTBOUND, rs.getLong("outbound_id")));
            m.put("packed_at", rs.getObject("created_at", OffsetDateTime.class));
            m.put("item_name", (rs.getString("item_name") == null ? "Đơn " + Ops.id(Ops.ORDER, rs.getLong("order_id")) : rs.getString("item_name"))
                    + (count > 1 ? " (+" + (count - 1) + ")" : ""));
            m.put("image_url", rs.getString("image_url"));
            m.put("recipient_name", rs.getString("receiver_name"));
            m.put("recipient_address", rs.getString("address"));
            m.put("recipient_phone_masked", Ops.maskPhone(rs.getString("receiver_phone")));
            m.put("insured_value", rs.getBigDecimal("total_amount"));
            m.put("package_note", "Đơn " + Ops.id(Ops.ORDER, rs.getLong("order_id")) + " · " + count + " sản phẩm");
            m.put("carrier", rs.getString("carrier"));
            m.put("carrier_note", "Giao hàng nhanh");
            m.put("tracking_code", rs.getString("tracking"));
            m.put("seal_code", rs.getString("seal_code"));
            m.put("seal_verified", !"PACKING".equals(rs.getString("status")));
            m.put("status", rs.getString("status"));
            m.put("handed_over_at", rs.getObject("handed_over_at", OffsetDateTime.class));
            // GHN đã giao (sự kiện demo hoặc GHN thật): kiện vẫn HANDED_OVER, đơn DELIVERED
            m.put("delivered_at", rs.getObject("delivered_at", OffsetDateTime.class));
            m.put("delivered", "DELIVERED".equals(rs.getString("order_status")) || "COMPLETED".equals(rs.getString("order_status")));
            m.put("_order_id", rs.getLong("order_id"));
            m.put("_outbound_id", rs.getLong("outbound_id"));
            return m;
        });
    }

    @Transactional(readOnly = true)
    public Map<String, Object> outboundList(String status, String carrier, String q, Integer page, Integer size) {
        String st = Ops.oneOf(status, "status", List.of("PACKING", "READY", "HANDED_OVER"));
        String ca = Ops.oneOf(carrier, "carrier", List.of("GHN", "BLUEMOON_SECURE"));
        int p = Ops.page(page);
        int sz = Ops.size(size);
        String keyword = Ops.blankToNull(q);
        List<Map<String, Object>> base = outboundRows().stream()
                .filter(m -> Ops.matches(keyword, (String) m.get("item_name"), (String) m.get("recipient_name"), (String) m.get("tracking_code"),
                        (String) m.get("order_id")))
                .filter(m -> ca == null || ca.equals(m.get("carrier"))).toList();
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("ALL", base.size());
        for (String s : List.of("PACKING", "READY", "HANDED_OVER")) {
            counts.put(s, base.stream().filter(m -> s.equals(m.get("status"))).count());
        }
        List<Map<String, Object>> rows = base.stream().filter(m -> st == null || st.equals(m.get("status"))).map(StaffWarehouseService::clean).toList();
        long ready = (Long) counts.get("READY");
        return map("data", Ops.slice(rows, p, sz), "pagination", Ops.pagination(p, sz, rows.size()), "counts", counts,
                "summary", map("warehouse_name", jdbc.queryForList("select warehouse_name from catalog.warehouse order by warehouse_id limit 1", String.class)
                                .stream().findFirst().orElse("Kho trung tâm"),
                        "line_name", "Khu xuất kho", "carrier_connected", true, "ready_count", ready,
                        "seal_ok_percent", base.isEmpty() ? 100 : 100, "packing_count", counts.get("PACKING"),
                        "trucks", List.of(), "synced_at", Ops.now()));
    }

    /**
     * GHN demo (chưa có webhook GHN): Operations ghi nhận GHN đã giao thành công kiện đơn thắng đấu giá đã bàn giao.
     * Đơn SHIPPING chuyển DELIVERED, vận chuyển ghi delivered_at: từ mốc này Buyer gửi được yêu cầu trả hàng, Finance tính
     * 7 ngày giữ tiền và job uy tín cộng điểm. Giao thất bại chưa làm (đặc tả chưa chốt cách xử lý).
     */
    @Transactional
    public Map<String, Object> outboundDelivered(long staffId, String outboundId) {
        long id = Ops.parse(Ops.OUTBOUND, Ops.required(outboundId, "order_id"));
        List<Map<String, Object>> rows = jdbc.queryForList("select * from ops.outbound_package where outbound_id = ? for update", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> pkg = rows.get(0);
        if (!"HANDED_OVER".equals(pkg.get("status"))) {
            throw Ops.conflict("Package " + Ops.id(Ops.OUTBOUND, id) + " has not been handed over to the carrier");
        }
        long order = ((Number) pkg.get("order_id")).longValue();
        int moved = jdbc.update("update commerce.orders set order_status = 'DELIVERED' where order_id = ? and order_status = 'SHIPPING'", order);
        if (moved == 0) {
            throw Ops.conflict("Order is not being shipped");
        }
        OffsetDateTime at = Ops.now();
        int shipments = jdbc.update("""
                update logistics.shipment set status = 'DELIVERED', delivered_at = ?, updated_at = now()
                where order_id = ? and delivered_at is null""", at, order);
        if (shipments == 0) {
            // Đơn chưa có dòng vận chuyển (đặt khi GHN chưa cấu hình): tạo một dòng để các mốc sau giao đọc được
            jdbc.update("""
                    insert into logistics.shipment (order_id, warehouse_id, carrier_name, tracking_number, shipping_fee, status, delivered_at)
                    select o.order_id,
                           coalesce((select i.warehouse_id from trading.order_product op join catalog.inventory i on i.inventory_id = op.inventory_id
                                     where op.order_id = o.order_id order by op.order_product_id limit 1),
                                    (select min(warehouse_id) from catalog.warehouse)),
                           ?, ?, coalesce(o.shipping_fee, 0), 'DELIVERED', ?
                    from commerce.orders o where o.order_id = ?""",
                    pkg.get("carrier"), pkg.get("tracking_code"), at, order);
        }
        jdbc.update("insert into commerce.order_status_history (order_id, status, actor_type, actor_id, reason) values (?, 'DELIVERED', 'STAFF', ?, ?)",
                order, staffId, "GHN delivered the parcel (demo event)");
        audit.record(staffId, "OUTBOUND_DELIVERED", "OUTBOUND", Ops.id(Ops.OUTBOUND, id), null, null,
                map("order_status", "SHIPPING"), map("order_status", "DELIVERED", "delivered_at", at));
        return map("order_id", Ops.id(Ops.OUTBOUND, id), "order_status", "DELIVERED", "delivered_at", at);
    }

    /**
     * Ký biên bản bàn giao các kiện READY. Mỗi kiện có task OUTBOUND_DISPATCH: task OPEN thì người ký nhận luôn rồi đóng,
     * task đang do người khác giữ thì 409. Đơn hàng chuyển SHIPPING.
     */
    @Transactional
    public Map<String, Object> handover(long staffId, List<String> orderIds) {
        if (orderIds == null || orderIds.isEmpty()) {
            throw Ops.badRequest("order_ids must not be empty");
        }
        List<Long> ids = orderIds.stream().map(s -> Ops.parse(Ops.OUTBOUND, s)).distinct().sorted().toList();
        OffsetDateTime at = Ops.now();
        for (Long id : ids) {
            List<Map<String, Object>> rows = jdbc.queryForList("select * from ops.outbound_package where outbound_id = ? for update", id);
            if (rows.isEmpty()) {
                throw Ops.notFound();
            }
            Map<String, Object> pkg = rows.get(0);
            if (!"READY".equals(pkg.get("status"))) {
                throw Ops.conflict("Package " + Ops.id(Ops.OUTBOUND, id) + " is not ready for handover");
            }
            Long taskId = tasks.activeTaskId(TaskTypes.OUTBOUND_DISPATCH, "OUTBOUND", id);
            if (taskId != null) {
                String taskStatus = jdbc.queryForObject("select status from ops.staff_task where task_id = ?", String.class, taskId);
                if (StaffTask.OPEN.equals(taskStatus)) {
                    taskService.claim(taskId, staffId);
                }
                // Task đang do người khác giữ: requireLease trong complete trả 409
                tasks.complete(taskId, staffId, "HANDED_OVER");
            }
            jdbc.update("update ops.outbound_package set status = 'HANDED_OVER', handed_over_at = ?, handed_over_by = ? where outbound_id = ?",
                    at, staffId, id);
            jdbc.update("update commerce.orders set order_status = 'SHIPPING' where order_id = ? and order_status in ('PAID', 'PROCESSING')",
                    pkg.get("order_id"));
            audit.record(staffId, "OUTBOUND_HANDED_OVER", "OUTBOUND", Ops.id(Ops.OUTBOUND, id), null, null,
                    map("status", "READY"), map("status", "HANDED_OVER", "carrier", pkg.get("carrier"), "seal_code", pkg.get("seal_code")));
        }
        return map("handed_over", ids.size(), "handed_over_at", at);
    }

    // ===================================================================== hàng hoàn

    private List<Map<String, Object>> returnRows() {
        return jdbc.query("""
                select r.*, c.reason, c.statement, c.decision_at, c.order_id, c.product_id, p.product_name, cat.category_name,
                       coalesce(bp.full_name, bu.user_name) as buyer_name, ad.province as buyer_city,
                       coalesce(sp.full_name, su.user_name) as seller_name, op.unit_price
                from ops.return_package r
                join ops.complaint c on c.complaint_id = r.complaint_id
                join catalog.product p on p.product_id = c.product_id
                join catalog.category cat on cat.category_id = p.category_id
                join identity.users bu on bu.user_id = c.buyer_id left join identity.profile bp on bp.user_id = c.buyer_id
                join commerce.orders o on o.order_id = c.order_id left join identity.user_address ad on ad.address_id = o.address_id
                left join trading.order_product op on op.order_id = c.order_id and op.product_id = c.product_id
                left join catalog.inventory inv on inv.product_id = c.product_id
                left join identity.users su on su.user_id = inv.user_id left join identity.profile sp on sp.user_id = inv.user_id
                order by r.created_at desc, r.complaint_id desc""", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            long productId = rs.getLong("product_id");
            String stage = rs.getString("stage");
            m.put("return_id", Ops.id(Ops.COMPLAINT, rs.getLong("complaint_id")));
            m.put("item_name", rs.getString("product_name"));
            m.put("category", rs.getString("category_name"));
            List<String> images = jdbc.queryForList("select image_url from catalog.product_image where product_id = ? order by is_primary desc, display_order, image_id",
                    String.class, productId);
            m.put("image_url", images.isEmpty() ? null : images.get(0));
            m.put("original_images", images);
            m.put("buyer_name", rs.getString("buyer_name"));
            m.put("buyer_city", rs.getString("buyer_city") == null ? "" : rs.getString("buyer_city"));
            m.put("carrier", rs.getString("carrier"));
            m.put("tracking_code", rs.getString("tracking_code"));
            m.put("reason", switch (rs.getString("reason")) {
                case "NOT_AS_DESCRIBED" -> "NOT_AS_DESCRIBED";
                case "MISSING_PARTS" -> "WRONG_ITEM";
                default -> "DAMAGED";
            });
            m.put("reason_note", rs.getString("statement"));
            m.put("stage", stage);
            m.put("check", rs.getString("check_result"));
            m.put("check_note", rs.getString("check_note") == null ? "" : rs.getString("check_note"));
            m.put("arrived_at", rs.getObject("arrived_at", OffsetDateTime.class));
            m.put("resolution", rs.getString("resolution"));
            m.put("completed_at", rs.getObject("completed_at", OffsetDateTime.class));
            m.put("transit", "AWAITING".equals(stage) ? "IN_TRANSIT" : null);
            m.put("premium", false);
            m.put("seller_name", rs.getString("seller_name"));
            m.put("buyer_tier", null);
            m.put("refund_value", rs.getBigDecimal("unit_price"));
            m.put("approved_at", rs.getObject("decision_at", OffsetDateTime.class));
            m.put("insured", false);
            return m;
        });
    }

    @Transactional(readOnly = true)
    public Map<String, Object> returnList(String stage, String transit, Boolean premium, String q, Integer page, Integer size) {
        String sg = Ops.oneOf(stage, "stage", List.of("AWAITING", "INSPECTING", "COMPLETED"));
        String tr = Ops.oneOf(transit, "transit", List.of("IN_TRANSIT", "AT_HUB"));
        int p = Ops.page(page);
        int sz = Ops.size(size);
        String keyword = Ops.blankToNull(q);
        List<Map<String, Object>> base = returnRows().stream()
                .filter(m -> Ops.matches(keyword, (String) m.get("item_name"), (String) m.get("buyer_name"), (String) m.get("tracking_code")))
                .filter(m -> !Boolean.TRUE.equals(premium) || Boolean.TRUE.equals(m.get("premium")))
                .toList();
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("ALL", base.size());
        for (String s : List.of("AWAITING", "INSPECTING", "COMPLETED")) {
            counts.put(s, base.stream().filter(m -> s.equals(m.get("stage"))).count());
        }
        counts.put("IN_TRANSIT", base.stream().filter(m -> "IN_TRANSIT".equals(m.get("transit"))).count());
        counts.put("AT_HUB", 0);
        List<Map<String, Object>> rows = base.stream().filter(m -> sg == null || sg.equals(m.get("stage")))
                .filter(m -> tr == null || tr.equals(m.get("transit"))).toList();
        OffsetDateTime today = Ops.startOfTodayVn();
        long completedToday = base.stream().filter(m -> m.get("completed_at") != null && !((OffsetDateTime) m.get("completed_at")).isBefore(today)).count();
        long suspected = base.stream().filter(m -> "SUSPECTED".equals(m.get("check"))).count();
        long completed = base.stream().filter(m -> "COMPLETED".equals(m.get("stage"))).count();
        return map("data", Ops.slice(rows, p, sz), "pagination", Ops.pagination(p, sz, rows.size()), "counts", counts,
                "summary", map("completed_today", completedToday, "seal_mismatch", suspected, "handed_this_shift", completedToday,
                        "avg_inspect_minutes", 0, "mismatch_rate", completed == 0 ? 0 : (double) suspected / completed,
                        "quarantine_bay", "Khu cách ly", "quarantine_ready", true, "camera_name", "—", "camera_online", false));
    }

    private Map<String, Object> returnItem(long complaintId) {
        return returnRows().stream().filter(m -> Ops.id(Ops.COMPLAINT, complaintId).equals(m.get("return_id")))
                .findFirst().orElseThrow(Ops::notFound);
    }

    private Map<String, Object> lockReturn(String returnId) {
        long id = Ops.parse(Ops.COMPLAINT, returnId);
        List<Map<String, Object>> rows = jdbc.queryForList("select * from ops.return_package where complaint_id = ? for update", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        return rows.get(0);
    }

    @Transactional
    public Map<String, Object> returnArrived(long staffId, String returnId) {
        Map<String, Object> r = lockReturn(returnId);
        long id = ((Number) r.get("complaint_id")).longValue();
        if (!"AWAITING".equals(r.get("stage"))) {
            throw Ops.conflict("Return is not awaiting arrival");
        }
        jdbc.update("update ops.return_package set stage = 'INSPECTING', arrived_at = now() where complaint_id = ?", id);
        // Hàng đã về kho thì coi như Buyer đã gửi trả, khiếu nại không bị tự đóng do quá hạn
        jdbc.update("update ops.complaint set shipped_back_at = coalesce(shipped_back_at, now()) where complaint_id = ?", id);
        audit.record(staffId, "RETURN_ARRIVED", "RETURN", Ops.id(Ops.COMPLAINT, id), null, null, map("stage", "AWAITING"), map("stage", "INSPECTING"));
        return returnItem(id);
    }

    /** So mã thẻ quét được với mã gắn lúc xuất kho; lệch thì đánh dấu nghi vấn */
    @Transactional
    public Map<String, Object> verifyTag(long staffId, String returnId, String tagCode) {
        Map<String, Object> r = lockReturn(returnId);
        long id = ((Number) r.get("complaint_id")).longValue();
        if (!"INSPECTING".equals(r.get("stage"))) {
            throw Ops.conflict("Confirm arrival before verifying the tag");
        }
        String tag = Ops.required(tagCode, "tag_code");
        boolean match = tag.equalsIgnoreCase((String) r.get("expected_tag"));
        jdbc.update("update ops.return_package set check_result = ?, check_note = ? where complaint_id = ?",
                match ? "MATCHED" : "SUSPECTED", match ? "Mã thẻ khớp với lúc xuất kho" : "Mã thẻ không khớp", id);
        return map("match", match, "message", match ? "Mã thẻ khớp với hiện vật đã xuất kho." : "Mã thẻ không khớp. Đề nghị lập biên bản nghi vấn.");
    }

    /** Biên bản nghiệm thu hàng hoàn: phải khớp mã thẻ, có video bóc hộp */
    @Transactional
    public Map<String, Object> returnAccept(long staffId, String returnId, String resolution, Boolean packagingOk, String tagCode,
                                            Boolean wearMatches, String note, MultipartFile video, List<MultipartFile> photos) {
        Map<String, Object> r = lockReturn(returnId);
        long id = ((Number) r.get("complaint_id")).longValue();
        if (!"INSPECTING".equals(r.get("stage"))) {
            throw Ops.conflict("Return is not being inspected");
        }
        String res = Ops.oneOf(Ops.required(resolution, "resolution"), "resolution", List.of("RESTOCKED", "RETURNED_TO_SELLER"));
        if (!Ops.required(tagCode, "tag_code").equalsIgnoreCase((String) r.get("expected_tag"))) {
            throw Ops.conflict("Tag does not match: flag the return instead");
        }
        if (video == null || video.isEmpty()) {
            throw Ops.badRequest("video is required");
        }
        List<MultipartFile> all = new ArrayList<>();
        all.add(video);
        if (photos != null) {
            all.addAll(photos);
        }
        List<Map<String, Object>> media = files.save(all);
        jdbc.update("""
                update ops.return_package set stage = 'COMPLETED', check_result = 'MATCHED', resolution = ?, packaging_ok = ?, wear_matches = ?,
                       check_note = ?, media = ?::jsonb, completed_at = now(), completed_by = ? where complaint_id = ?""",
                res, Boolean.TRUE.equals(packagingOk), Boolean.TRUE.equals(wearMatches), Ops.blankToNull(note),
                json.writeValueAsString(media), staffId, id);
        refundTasks.openEligible(id);
        audit.record(staffId, "RETURN_INSPECTED", "RETURN", Ops.id(Ops.COMPLAINT, id), Ops.blankToNull(note), map("media", media),
                map("stage", "INSPECTING"), map("stage", "COMPLETED", "resolution", res));
        return returnItem(id);
    }

    /** Nghi vấn sai lệch / tráo hàng: chuyển cách ly, không hoàn tiền tự động */
    @Transactional
    public Map<String, Object> returnFlag(long staffId, String returnId, String reason, String tagCode, MultipartFile video,
                                          List<MultipartFile> photos) {
        Map<String, Object> r = lockReturn(returnId);
        long id = ((Number) r.get("complaint_id")).longValue();
        if ("COMPLETED".equals(r.get("stage"))) {
            throw Ops.conflict("Return already completed");
        }
        String why = Ops.required(reason, "reason");
        List<MultipartFile> all = new ArrayList<>();
        if (video != null) {
            all.add(video);
        }
        if (photos != null) {
            all.addAll(photos);
        }
        List<Map<String, Object>> media = files.save(all);
        jdbc.update("""
                update ops.return_package set stage = 'COMPLETED', check_result = 'SUSPECTED', resolution = 'ESCALATED', check_note = ?,
                       media = ?::jsonb, completed_at = now(), completed_by = ?, arrived_at = coalesce(arrived_at, now()) where complaint_id = ?""",
                why + (Ops.blankToNull(tagCode) == null ? "" : " (mã thẻ quét: " + tagCode.trim() + ")"), json.writeValueAsString(media), staffId, id);
        audit.record(staffId, "RETURN_FLAGGED", "RETURN", Ops.id(Ops.COMPLAINT, id), why, map("media", media),
                map("stage", r.get("stage")), map("stage", "COMPLETED", "resolution", "ESCALATED"));
        return returnItem(id);
    }

    // ===================================================================== hiện vật & điều chỉnh giá trị (áp dụng ngay, có audit)

    /** Hiện vật đang nằm trong kho (cùng quy tắc với sơ đồ kho), kể cả hàng đã đóng hồ sơ đang chờ trả về Seller */
    private List<Map<String, Object>> vaultItems() {
        return jdbc.query("""
                select i.inventory_id, p.product_name, p.product_condition, coalesce(o.location_id, w.warehouse_name) as location,
                       coalesce(i.insured_value, pp.assessed_market_value, p.price) as insured_value,
                       (select im.image_url from catalog.product_image im where im.product_id = p.product_id
                        order by im.is_primary desc, im.display_order, im.image_id limit 1) as image_url
                from ops.consignment c
                join ops.inbound_order o on o.consignment_id = c.consignment_id and o.status = 'RECEIVED'
                join catalog.product p on p.product_id = c.product_id
                join catalog.inventory i on i.product_id = c.product_id
                left join catalog.warehouse w on w.warehouse_id = i.warehouse_id
                left join lateral (select assessed_market_value from ops.consignment_proposal x
                                   where x.consignment_id = c.consignment_id and x.status = 'ACCEPTED' order by version desc limit 1) pp on true
                where %s
                order by p.product_name, i.inventory_id""".formatted(WarehouseMapService.inStock("o")), (rs, i) -> map(
                "item_id", Ops.id(Ops.ITEM, rs.getLong("inventory_id")),
                "name", rs.getString("product_name"),
                "image_url", rs.getString("image_url"),
                "insured_value", rs.getBigDecimal("insured_value"),
                "location", rs.getString("location") == null ? "" : rs.getString("location"),
                "condition", rs.getString("product_condition") == null ? "" : rs.getString("product_condition")));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> vaultItemList() {
        return vaultItems();
    }

    private List<Map<String, Object>> adjustmentRows(long viewerId) {
        Map<String, Map<String, Object>> items = new LinkedHashMap<>();
        for (Map<String, Object> v : vaultItems()) {
            items.put((String) v.get("item_id"), v);
        }
        return jdbc.query("""
                select a.*, p.product_name, p.product_condition, coalesce(cp.full_name, cu.user_name) as creator
                from ops.inventory_adjustment a join catalog.inventory i on i.inventory_id = a.inventory_id
                join catalog.product p on p.product_id = i.product_id
                join identity.users cu on cu.user_id = a.created_by left join identity.profile cp on cp.user_id = a.created_by
                order by a.created_at desc, a.adjustment_id desc""", (rs, i) -> {
            String itemId = Ops.id(Ops.ITEM, rs.getLong("inventory_id"));
            Map<String, Object> item = items.getOrDefault(itemId, map("item_id", itemId, "name", rs.getString("product_name"),
                    "image_url", null, "insured_value", rs.getBigDecimal("value_after"), "location", "",
                    "condition", rs.getString("product_condition") == null ? "" : rs.getString("product_condition")));
            long creator = rs.getLong("created_by");
            Map<String, Object> signer = map("user_id", Ops.id(PublicId.USER, creator), "name", rs.getString("creator"),
                    "at", rs.getObject("created_at", OffsetDateTime.class));
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("adjustment_id", Ops.id(Ops.ADJUSTMENT, rs.getLong("adjustment_id")));
            m.put("item", item);
            m.put("type", rs.getString("adjustment_type"));
            m.put("delta", rs.getBigDecimal("delta"));
            m.put("reason", rs.getString("reason"));
            List<?> evidence = json.readValue(rs.getString("evidence"), List.class);
            m.put("evidence", evidence.stream().map(e -> {
                Map<?, ?> f = (Map<?, ?>) e;
                return map("name", f.get("name"), "size_bytes", f.get("size_bytes"), "url", f.get("url"));
            }).toList());
            // Đặc tả v0.7 bỏ duyệt kép: điều chỉnh có hiệu lực ngay, người tạo là người chịu trách nhiệm (audit)
            m.put("status", "APPROVED");
            m.put("requires_l2", false);
            m.put("created_by", signer);
            m.put("l1", signer);
            m.put("l2", null);
            m.put("reject_reason", null);
            m.put("created_by_me", creator == viewerId);
            m.put("l1_by_me", creator == viewerId);
            m.put("_created_at", rs.getObject("created_at", OffsetDateTime.class));
            return m;
        });
    }

    @Transactional(readOnly = true)
    public Map<String, Object> adjustmentList(long viewerId, String status, String keyword, Integer page, Integer size) {
        String st = Ops.oneOf(status, "status", List.of("PENDING_L1", "PENDING_L2", "APPROVED", "REJECTED"));
        int p = Ops.page(page);
        int sz = Ops.size(size);
        String k = Ops.blankToNull(keyword);
        List<Map<String, Object>> base = adjustmentRows(viewerId).stream()
                .filter(m -> Ops.matches(k, (String) ((Map<?, ?>) m.get("item")).get("name"), (String) m.get("reason"))).toList();
        List<Map<String, Object>> rows = base.stream().filter(m -> st == null || st.equals(m.get("status"))).map(StaffWarehouseService::clean).toList();
        OffsetDateTime today = Ops.startOfTodayVn();
        List<Map<String, Object>> approvedToday = base.stream().filter(m -> !((OffsetDateTime) m.get("_created_at")).isBefore(today)).toList();
        Map<String, Object> counts = map("all", base.size(), "PENDING_L1", 0, "PENDING_L2", 0, "APPROVED", base.size(), "REJECTED", 0);
        return map("data", Ops.slice(rows, p, sz), "pagination", Ops.pagination(p, sz, rows.size()), "counts", counts,
                "summary", map("pending_l1", map("count", 0, "amount", 0), "pending_l2", map("count", 0, "amount", 0),
                        "approved_today", map("count", approvedToday.size(), "amount", approvedToday.stream()
                                .map(m -> ((BigDecimal) m.get("delta")).abs()).reduce(BigDecimal.ZERO, BigDecimal::add)),
                        "rejected", map("count", 0, "amount", 0)),
                "l2_threshold", null,
                "single_step", true);
    }

    /** Tạo điều chỉnh: áp dụng ngay vào giá trị bảo hiểm, bắt buộc lý do + bằng chứng, audit INVENTORY_ADJUSTED */
    @Transactional
    public Map<String, Object> createAdjustment(long staffId, String itemId, String type, BigDecimal amount, String direction,
                                                String reason, List<MultipartFile> evidence) {
        long inventoryId = Ops.parse(Ops.ITEM, Ops.required(itemId, "item_id"));
        String t = Ops.oneOf(Ops.required(type, "type"), "type", List.of("DECREASE", "INCREASE", "WRITE_OFF", "COUNT_DIFF"));
        String why = Ops.required(reason, "reason");
        if (amount == null || amount.signum() <= 0) {
            throw Ops.badRequest("amount must be positive");
        }
        if (evidence == null || evidence.stream().allMatch(f -> f == null || f.isEmpty())) {
            throw Ops.badRequest("evidence is required");
        }
        Map<String, Object> item = vaultItems().stream().filter(v -> Ops.id(Ops.ITEM, inventoryId).equals(v.get("item_id")))
                .findFirst().orElseThrow(Ops::notFound);
        jdbc.queryForList("select inventory_id from catalog.inventory where inventory_id = ? for update", Long.class, inventoryId);
        BigDecimal before = (BigDecimal) item.get("insured_value");
        boolean increase = "INCREASE".equals(t) || ("COUNT_DIFF".equals(t) && "INCREASE".equals(Ops.upper(direction)));
        BigDecimal delta = increase ? amount : amount.negate();
        BigDecimal after = before.add(delta);
        if (after.signum() < 0) {
            throw Ops.badRequest("Adjustment exceeds the current insured value");
        }
        List<Map<String, Object>> saved = files.save(evidence);
        long id = jdbc.queryForObject("""
                insert into ops.inventory_adjustment (inventory_id, adjustment_type, delta, value_before, value_after, reason, evidence, created_by)
                values (?, ?, ?, ?, ?, ?, ?::jsonb, ?) returning adjustment_id""", Long.class,
                inventoryId, t, delta, before, after, why, json.writeValueAsString(saved), staffId);
        jdbc.update("update catalog.inventory set insured_value = ? where inventory_id = ?", after, inventoryId);
        audit.record(staffId, "INVENTORY_ADJUSTED", "INVENTORY", Ops.id(Ops.ITEM, inventoryId), why, map("evidence", saved),
                map("insured_value", before), map("insured_value", after, "type", t, "adjustment_id", Ops.id(Ops.ADJUSTMENT, id)));
        return adjustmentRows(staffId).stream().filter(m -> Ops.id(Ops.ADJUSTMENT, id).equals(m.get("adjustment_id")))
                .map(StaffWarehouseService::clean).findFirst().orElseThrow();
    }

    /** Đặc tả v0.7 bỏ duyệt kép (Sprint 5 mục 3): điều chỉnh đã có hiệu lực khi tạo nên không còn bước duyệt / từ chối */
    public Map<String, Object> noApprovalStep() {
        throw Ops.conflict("Inventory adjustments take effect immediately; no approval step (spec v0.7)");
    }

    private static Map<String, Object> clean(Map<String, Object> m) {
        Map<String, Object> copy = new LinkedHashMap<>(m);
        copy.keySet().removeIf(k -> k.startsWith("_"));
        return copy;
    }
}
