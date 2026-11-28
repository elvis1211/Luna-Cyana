package com.nexus.backend.staffops.consignment;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.DepositAmounts;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Staff AUCTION thẩm định ký gửi (SCRUM-554 AC-01): hàng đợi CONSIGNMENT_REQUEST, hồ sơ thẩm định, đề xuất giá,
 * yêu cầu kiểm định tại kho, từ chối. Quyết định gọi OpsTasks.requireHeld đầu tiên và ghi audit cùng transaction.
 */
@Service
public class StaffConsignmentService {

    /** Trạng thái hồ sơ còn cần AUCTION xử lý (có task CONSIGNMENT_REQUEST) */
    private static final Set<String> APPRAISABLE = Set.of("SUBMITTED", "REVISION_REQUESTED", "UNSOLD");

    private final JdbcTemplate jdbc;
    private final ConsignmentService consignments;
    private final OpsTasks tasks;
    private final OpsSettings settings;
    private final AuditService audit;

    public StaffConsignmentService(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, ConsignmentService consignments, OpsTasks tasks,
                                   OpsSettings settings, AuditService audit) {
        this.jdbc = opsJdbc.template();
        this.consignments = consignments;
        this.tasks = tasks;
        this.settings = settings;
        this.audit = audit;
    }

    /** GET /staff/auction/consignment-queue */
    @Transactional(readOnly = true)
    public Map<String, Object> queue(long viewerId, String tab, String q, String category, String sort, Integer page, Integer size) {
        String t = Ops.oneOf(tab == null ? "ALL" : tab, "tab", List.of("ALL", "OPEN", "IN_PROGRESS", "DONE"));
        String s = Ops.oneOf(sort == null ? "PRIORITY" : sort, "sort", List.of("PRIORITY", "OLDEST", "NEWEST", "PRICE_DESC"));
        int p = Ops.page(page);
        int sz = Ops.size(size);
        String keyword = Ops.blankToNull(q);
        String cat = Ops.blankToNull(category);
        List<Map<String, Object>> all = jdbc.query("""
                select t.task_id, t.status, t.created_at, t.claimed_at, t.lease_expires_at, t.closed_at, t.assignee_id,
                       coalesce(ap.full_name, au.user_name) as assignee_name,
                       c.consignment_id, c.desired_reserve, p.product_name, p.description, p.price, cat.category_name,
                       coalesce(sp.full_name, su.user_name) as owner_name,
                       (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                        order by i.is_primary desc, i.display_order, i.image_id limit 1) as image_url
                from ops.staff_task t
                join ops.consignment c on t.ref_type = 'CONSIGNMENT' and c.consignment_id = t.ref_id
                join catalog.product p on p.product_id = c.product_id
                join catalog.category cat on cat.category_id = p.category_id
                join identity.users su on su.user_id = c.seller_id
                left join identity.profile sp on sp.user_id = c.seller_id
                left join identity.users au on au.user_id = t.assignee_id
                left join identity.profile ap on ap.user_id = t.assignee_id
                where t.task_type = 'CONSIGNMENT_REQUEST' and t.status in ('OPEN', 'IN_PROGRESS', 'DONE')
                order by t.created_at, t.task_id""", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("task_id", "TSK-" + String.format("%03d", rs.getLong("task_id")));
            m.put("consignment_id", Ops.id(Ops.CONSIGNMENT, rs.getLong("consignment_id")));
            m.put("title", rs.getString("product_name"));
            m.put("category", rs.getString("category_name"));
            m.put("note", rs.getString("description") == null ? "" : rs.getString("description"));
            m.put("image_url", rs.getString("image_url") == null ? "" : rs.getString("image_url"));
            m.put("owner_name", rs.getString("owner_name"));
            m.put("owner_tier", null);
            BigDecimal proposed = rs.getBigDecimal("desired_reserve") != null ? rs.getBigDecimal("desired_reserve") : rs.getBigDecimal("price");
            m.put("proposed_price", proposed);
            m.put("insured_value", rs.getBigDecimal("price"));
            m.put("status", rs.getString("status"));
            long assignee = rs.getLong("assignee_id");
            boolean unassigned = rs.wasNull();
            m.put("assignee", unassigned ? null : map("user_id", Ops.id(PublicId.USER, assignee), "full_name", rs.getString("assignee_name")));
            m.put("_assignee", unassigned ? null : assignee);
            m.put("created_at", rs.getObject("created_at", OffsetDateTime.class));
            m.put("claimed_at", rs.getObject("claimed_at", OffsetDateTime.class));
            m.put("lease_expires_at", rs.getObject("lease_expires_at", OffsetDateTime.class));
            m.put("_closed_at", rs.getObject("closed_at", OffsetDateTime.class));
            return m;
        });
        // Task DONE chỉ giữ trong 30 ngày gần nhất để tab "Đã xong" không phình mãi
        OffsetDateTime doneSince = Ops.now().minusDays(30);
        all.removeIf(m -> "DONE".equals(m.get("status")) && ((OffsetDateTime) m.get("_closed_at")).isBefore(doneSince));
        List<String> categories = all.stream().map(m -> (String) m.get("category")).distinct().sorted().toList();
        List<Map<String, Object>> filtered = all.stream()
                .filter(m -> Ops.matches(keyword, (String) m.get("title"), (String) m.get("owner_name"), (String) m.get("consignment_id")))
                .filter(m -> cat == null || cat.equals(m.get("category")))
                .toList();
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("ALL", filtered.size());
        for (String st : List.of("OPEN", "IN_PROGRESS", "DONE")) {
            counts.put(st, filtered.stream().filter(m -> st.equals(m.get("status"))).count());
        }
        List<Map<String, Object>> rows = new ArrayList<>(filtered.stream().filter(m -> "ALL".equals(t) || t.equals(m.get("status"))).toList());
        Comparator<Map<String, Object>> byCreated = Comparator.comparing(m -> (OffsetDateTime) m.get("created_at"));
        rows.sort(switch (s) {
            case "NEWEST" -> byCreated.reversed();
            case "PRICE_DESC" -> Comparator.comparing((Map<String, Object> m) -> (BigDecimal) m.get("proposed_price")).reversed();
            default -> byCreated;
        });
        OffsetDateTime today = Ops.startOfTodayVn();
        long open = all.stream().filter(m -> "OPEN".equals(m.get("status"))).count();
        long inProgress = all.stream().filter(m -> "IN_PROGRESS".equals(m.get("status"))).count();
        List<Map<String, Object>> doneToday = all.stream().filter(m -> "DONE".equals(m.get("status"))
                && !((OffsetDateTime) m.get("_closed_at")).isBefore(today)).toList();
        long slaMet = jdbc.queryForObject("""
                select count(*) from ops.staff_task where task_type = 'CONSIGNMENT_REQUEST' and status = 'DONE'
                  and closed_at >= ? and (sla_due_at is null or closed_at <= sla_due_at)""", Long.class, today);
        BigDecimal pendingValue = all.stream().filter(m -> !"DONE".equals(m.get("status")))
                .map(m -> (BigDecimal) m.get("proposed_price")).reduce(BigDecimal.ZERO, BigDecimal::add);
        Map<String, Object> summary = map(
                "open", open,
                "open_new_today", all.stream().filter(m -> "OPEN".equals(m.get("status"))
                        && !((OffsetDateTime) m.get("created_at")).isBefore(today)).count(),
                "in_progress", inProgress,
                "appraisers", all.stream().filter(m -> "IN_PROGRESS".equals(m.get("status"))).map(m -> m.get("_assignee")).distinct().count(),
                "done_today", doneToday.size(),
                "sla_rate", doneToday.isEmpty() ? 1.0 : (double) slaMet / doneToday.size(),
                "estimated_floor_value", pendingValue,
                "batch_target_value", null,
                "batch_label", "Hồ sơ đang chờ");
        Map<String, Object> next = all.stream().filter(m -> "OPEN".equals(m.get("status"))).findFirst()
                .map(m -> map("task_id", m.get("task_id"), "title", m.get("title"))).orElse(null);
        List<Map<String, Object>> mine = all.stream().filter(m -> "IN_PROGRESS".equals(m.get("status"))
                && Long.valueOf(viewerId).equals(m.get("_assignee"))).map(StaffConsignmentService::clean).toList();
        return map(
                "synced_at", Ops.now(),
                "summary", summary,
                "counts", counts,
                "categories", categories,
                "next_up", next,
                "mine", mine,
                "data", Ops.slice(rows, p, sz).stream().map(StaffConsignmentService::clean).toList(),
                "pagination", Ops.pagination(p, sz, rows.size()));
    }

    /** GET /staff/auction/consignments/{id}/appraisal */
    @Transactional(readOnly = true)
    public Map<String, Object> appraisal(String consignmentId) {
        long id = Ops.parse(Ops.CONSIGNMENT, consignmentId);
        Map<String, Object> r = consignments.row(id);
        long productId = ((Number) r.get("product_id")).longValue();
        Map<String, Object> task = jdbc.query("""
                select t.task_id, t.status, t.claimed_at, t.lease_expires_at, t.assignee_id, coalesce(pr.full_name, u.user_name) as name
                from ops.staff_task t left join identity.users u on u.user_id = t.assignee_id
                left join identity.profile pr on pr.user_id = t.assignee_id
                where t.task_type = 'CONSIGNMENT_REQUEST' and t.ref_type = 'CONSIGNMENT' and t.ref_id = ?
                order by (t.status in ('OPEN', 'IN_PROGRESS')) desc, t.task_id desc limit 1""", (rs, i) -> {
            long assignee = rs.getLong("assignee_id");
            boolean none = rs.wasNull();
            return map("task_id", "TSK-" + String.format("%03d", rs.getLong("task_id")), "task_status", rs.getString("status"),
                    "assignee", none ? null : map("user_id", Ops.id(PublicId.USER, assignee), "full_name", rs.getString("name")),
                    "claimed_at", rs.getObject("claimed_at", OffsetDateTime.class),
                    "lease_expires_at", rs.getObject("lease_expires_at", OffsetDateTime.class));
        }, id).stream().findFirst().orElse(map("task_id", null, "task_status", "DONE", "assignee", null, "claimed_at", null, "lease_expires_at", null));
        BigDecimal listed = (BigDecimal) r.get("product_price");
        BigDecimal target = r.get("desired_reserve") != null ? (BigDecimal) r.get("desired_reserve") : listed;
        BigDecimal opening = target.multiply(new BigDecimal("0.60")).setScale(-3, RoundingMode.FLOOR).max(settings.minStartingPrice);
        Map<String, Object> suggestion = map(
                "opening_bid", opening,
                "estimate_low", target.multiply(new BigDecimal("0.80")).setScale(-3, RoundingMode.FLOOR),
                "estimate_high", target.multiply(new BigDecimal("1.20")).setScale(-3, RoundingMode.CEILING),
                "reserve_price", target.max(opening),
                "bid_increment", BidIncrements.fromStartingPrice(opening, new BigDecimal("5")));
        List<Map<String, Object>> images = jdbc.query("""
                select image_url from catalog.product_image where product_id = ? order by is_primary desc, display_order, image_id""",
                (rs, i) -> map("url", rs.getString(1), "caption", r.get("product_name")), productId);
        Map<String, Object> product = jdbc.queryForMap("select product_branch, product_condition, serial_number, description from catalog.product where product_id = ?", productId);
        long sold = jdbc.queryForObject("""
                select count(*) from auction.auction a join catalog.inventory i on i.product_id = a.product_id
                where i.user_id = ? and a.status = 'ENDED' and a.winner_id is not null""", Long.class, r.get("seller_id"));
        List<Map<String, Object>> sessions = jdbc.query("""
                select session_id, name, starts_at from ops.auction_session where status = 'SCHEDULED' and starts_at > now()
                union all
                select session_id, name, starts_at from ops.auction_session where status = 'DRAFT'
                order by starts_at""", (rs, i) -> map("session_id", Ops.id(Ops.SESSION, rs.getLong(1)), "name", rs.getString(2),
                "starts_at", rs.getObject(3, OffsetDateTime.class)));
        List<Map<String, Object>> history = jdbc.query("""
                select to_char(date_trunc('quarter', a.closed_at at time zone 'Asia/Ho_Chi_Minh'), '"Q"Q/YYYY') as label,
                       avg(a.hammer_price) as value
                from auction.auction a join catalog.product p on p.product_id = a.product_id
                where p.category_id = (select category_id from catalog.product where product_id = ?)
                  and a.status = 'ENDED' and a.hammer_price is not null and a.closed_at is not null
                group by 1, date_trunc('quarter', a.closed_at at time zone 'Asia/Ho_Chi_Minh')
                order by date_trunc('quarter', a.closed_at at time zone 'Asia/Ho_Chi_Minh') desc limit 6""",
                (rs, i) -> map("label", rs.getString(1), "value", rs.getBigDecimal(2).setScale(0, RoundingMode.HALF_UP)), productId);
        java.util.Collections.reverse(history);
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("consignment_id", Ops.id(Ops.CONSIGNMENT, id));
        d.putAll(task);
        d.put("title", r.get("product_name"));
        d.put("category", r.get("category_name"));
        d.put("origin", product.get("product_branch") == null ? "" : product.get("product_branch"));
        d.put("era", product.get("product_condition") == null ? "" : product.get("product_condition"));
        d.put("dimensions", null);
        d.put("certificate", null);
        d.put("verified_registry", false);
        d.put("images", images);
        d.put("analysis", null);
        d.put("owner", map("name", r.get("seller_name"), "tier", null, "escrow_active", false, "items_sold", sold));
        d.put("seller_target", target);
        d.put("seller_reserve", r.get("desired_reserve") != null ? r.get("desired_reserve") : target);
        d.put("deposit_rate", new BigDecimal("0.10"));
        d.put("suggestion", suggestion);
        // Quy tắc giá cho form đề xuất (v0.8 mục 5.3, 6.2): Starting tối thiểu, bước giá ≥ 5% Starting, phí ký gửi theo bậc
        String svc = (String) r.get("service_type");
        d.put("pricing_rules", map(
                "min_starting_price", settings.minStartingPrice,
                "min_increment_percent", 5,
                "service_type", svc,
                "fee_tiers", feeSchedules != null ? feeSchedules.tiersFor(svc) : List.of()));
        d.put("sessions", sessions);
        d.put("price_history", history);
        d.put("price_history_label", "Giá gõ búa trung bình cùng danh mục theo quý");
        d.put("outcome", outcome(id, r));
        d.put("service_type", r.get("service_type"));
        d.put("status", r.get("status"));
        // Premium: ảnh, checklist của Operations và kết luận kiểm tra hàng
        Map<String, Object> full = consignments.detail(id);
        d.put("inbound", full.get("inbound"));
        d.put("premium_check", full.get("premium_check"));
        return d;
    }

    private Map<String, Object> outcome(long id, Map<String, Object> r) {
        if ("REJECTED".equals(r.get("status"))) {
            return map("type", "REJECTED", "at", r.get("updated_at"), "proposal", null, "note", r.get("reject_reason"));
        }
        List<Map<String, Object>> latest = jdbc.queryForList("""
                select * from ops.consignment_proposal where consignment_id = ? order by version desc limit 1""", id);
        if (!latest.isEmpty() && !Set.of("SUBMITTED", "REVISION_REQUESTED").contains(r.get("status"))) {
            Map<String, Object> p = latest.get(0);
            Object session = p.get("session_id");
            return map("type", "PROPOSED", "at", p.get("created_at"), "note", p.get("note"), "proposal", map(
                    "opening_bid", p.get("starting_price"), "estimate_low", p.get("estimate_low"),
                    "estimate_high", p.get("estimate_high"), "reserve_price", p.get("reserve_price"),
                    "bid_increment", p.get("bid_increment"), "buy_now_price", p.get("buy_now_price"),
                    "market_value_tier", p.get("market_value_tier"), "service_fee", p.get("service_fee"),
                    "session_id", session == null ? null : Ops.id(Ops.SESSION, ((Number) session).longValue()),
                    "appraisal_note", p.get("note")));
        }
        // v0.8 không có bước kiểm định tại kho trước báo giá (mục 2, "Không làm"); hồ sơ từng ghi inspection_note vẫn định giá bình thường.
        // Kiểm tra hàng Premium diễn ra sau khi nhập kho (premium_check).
        return null;
    }

    /**
     * POST /staff/auction/consignments/{id}/proposal: Reserve bắt buộc ≥ giá khởi điểm (BR-AUC-01), phiên mới
     * dùng bước giá theo % (tối thiểu 5%). Mỗi lần đề xuất là một version mới, version trước SUPERSEDED.
     */
    @Transactional
    public Map<String, Object> propose(long staffId, String consignmentId, Map<String, Object> body) {
        long id = Ops.parse(Ops.CONSIGNMENT, consignmentId);
        jdbc.queryForList("select consignment_id from ops.consignment where consignment_id = ? for update", Long.class, id);
        long taskId = tasks.requireHeld(TaskTypes.CONSIGNMENT_REQUEST, ConsignmentService.REF_TYPE, id, staffId);
        consignments.requireStatus(id, APPRAISABLE);
        // A03: báo giá lại sau ADJUST + Seller yêu cầu xem lại: phí đã trả của hồ sơ vẫn giữ, Seller đồng ý thì không trả lần hai
        createProposal(staffId, id, body, consignments.row(id).get("fee_paid_at") != null);
        tasks.complete(taskId, staffId, "PROPOSED");
        return appraisal(Ops.id(Ops.CONSIGNMENT, id));
    }

    /**
     * Tạo phiên bản báo giá mới (bản trước SUPERSEDED), chuyển hồ sơ sang PROPOSED và ghi audit.
     * feeAlreadyPaid = true: báo giá điều chỉnh sau kiểm tra hàng Premium (phí đã trả, Seller đồng ý thì không trả lại).
     */
    private long createProposal(long staffId, long id, Map<String, Object> body, boolean feeAlreadyPaid) {
        BigDecimal opening = positive(body, "opening_bid");
        BigDecimal low = positive(body, "estimate_low");
        BigDecimal high = positive(body, "estimate_high");
        BigDecimal reserve = positive(body, "reserve_price");
        BigDecimal increment = positive(body, "bid_increment");
        if (opening.compareTo(settings.minStartingPrice) < 0) {
            throw Ops.badRequest("opening_bid must be at least " + settings.minStartingPrice.toPlainString());
        }
        if (reserve.compareTo(opening) < 0) {
            throw Ops.badRequest("reserve_price must be at least opening_bid");
        }
        // Mua ngay tùy chọn, phải cao hơn Reserve (BR-BID-03)
        BigDecimal buyNow = optionalPositive(body, "buy_now_price");
        if (buyNow != null && buyNow.compareTo(reserve) <= 0) {
            throw Ops.badRequest("buy_now_price must be greater than reserve_price");
        }
        if (high.compareTo(low) < 0) {
            throw Ops.badRequest("estimate_high must be at least estimate_low");
        }
        BigDecimal minIncrement = BidIncrements.fromStartingPrice(opening, new BigDecimal("5"));
        if (increment.compareTo(minIncrement) < 0) {
            throw Ops.badRequest("bid_increment must be at least 5% of opening_bid (" + minIncrement.toPlainString() + ")");
        }
        // v0.8 mục 6.2: bước giá làm tròn theo bậc 1.000đ (dưới 10.000đ) hoặc 10.000đ, để số Seller đồng ý trùng số phòng đấu giá dùng
        BigDecimal unit = increment.compareTo(new BigDecimal("10000")) < 0 ? new BigDecimal("1000") : new BigDecimal("10000");
        if (increment.remainder(unit).signum() != 0) {
            throw Ops.badRequest("bid_increment must be a multiple of " + unit.toPlainString());
        }
        Long sessionId = null;
        Object session = body.get("session_id");
        if (session != null && !session.toString().isBlank()) {
            sessionId = Ops.parse(Ops.SESSION, session.toString());
            if (jdbc.queryForObject("select count(*) from ops.auction_session where session_id = ?", Integer.class, sessionId) == 0) {
                throw Ops.badRequest("Unknown session_id");
            }
        }
        String note = Ops.blankToNull(body.get("appraisal_note") == null ? null : body.get("appraisal_note").toString());
        String serviceType = (String) consignments.row(id).get("service_type");
        BigDecimal market = low.add(high).divide(new BigDecimal("2"), 0, RoundingMode.HALF_UP);
        // Biểu phí Admin đang áp dụng (chưa có thì mức cấu hình); lưu phiên bản vào báo giá (mục 5.3)
        com.nexus.backend.admin.FeeScheduleService.Quote fee = feeSchedules != null ? feeSchedules.quote(serviceType, market)
                : new com.nexus.backend.admin.FeeScheduleService.Quote(settings.tierOf(market),
                        settings.serviceFee(serviceType, settings.tierOf(market)), null);
        String tier = fee.tier();
        jdbc.update("update ops.consignment_proposal set status = 'SUPERSEDED' where consignment_id = ? and status = 'ACTIVE'", id);
        int version = jdbc.queryForObject("select coalesce(max(version), 0) + 1 from ops.consignment_proposal where consignment_id = ?", Integer.class, id);
        long proposalId = jdbc.queryForObject("""
                insert into ops.consignment_proposal (consignment_id, version, market_value_tier, assessed_market_value, starting_price,
                    reserve_price, estimate_low, estimate_high, bid_increment, buy_now_price, service_fee, commission_rate, session_id, note,
                    status, created_by, respond_by, fee_already_paid, fee_schedule_version)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, now() + ? * interval '1 second', ?, ?) returning proposal_id""",
                Long.class, id, version, tier, market, opening, reserve, low, high, increment, buyNow,
                fee.fee(), settings.commissionAuction, sessionId, note, staffId, settings.respondWithin.toSeconds(),
                feeAlreadyPaid, fee.version());
        jdbc.update("update ops.consignment set status = 'PROPOSED', updated_at = now() where consignment_id = ?", id);
        audit.record(staffId, "PROPOSAL_CREATED", "CONSIGNMENT", Ops.id(Ops.CONSIGNMENT, id), note, null, null, map(
                "proposal_id", Ops.id(Ops.PROPOSAL, proposalId), "version", version, "opening_bid", opening,
                "reserve_price", reserve, "estimate_low", low, "estimate_high", high, "bid_increment", increment,
                "buy_now_price", buyNow, "market_value_tier", tier,
                "service_fee", fee.fee(), "fee_schedule_version", fee.version(), "deposit", DepositAmounts.of(opening)));
        return proposalId;
    }

    /**
     * POST /staff/auction/consignments/{id}/premium-check: AUCTION kết luận kiểm tra hàng Premium (BR-APP-01, BR-APP-02, mục 5.6)
     * dựa trên ảnh và checklist của Operations. Phải giữ task PREMIUM_CHECK.
     * <ul>
     *   <li>MATCH: khớp hồ sơ, hồ sơ VERIFIED, đủ điều kiện xếp lịch.</li>
     *   <li>ADJUST: gửi báo giá điều chỉnh (proposal); Seller đồng ý lại, tier thấp hơn hoàn chênh lệch, cao hơn không thu thêm.</li>
     *   <li>WITHDRAW: rút, giữ 20% phí kiểm định, hoàn 80%, trả hàng cho Seller (Seller chịu ship).</li>
     *   <li>REJECT: từ chối (nghi hàng giả / khai sai cố ý): không hoàn phí, trả hàng (Seller chịu ship), trừ 30 điểm Seller.</li>
     * </ul>
     */
    @Transactional
    public Map<String, Object> premiumCheck(long staffId, String consignmentId, String decision, String note, Map<String, Object> proposal) {
        long id = Ops.parse(Ops.CONSIGNMENT, consignmentId);
        jdbc.queryForList("select consignment_id from ops.consignment where consignment_id = ? for update", Long.class, id);
        long taskId = tasks.requireHeld(TaskTypes.PREMIUM_CHECK, ConsignmentService.REF_TYPE, id, staffId);
        consignments.requireStatus(id, Set.of("RECEIVED", "DISCREPANCY"));
        String d = Ops.oneOf(Ops.required(decision, "decision"), "decision", List.of("MATCH", "ADJUST", "WITHDRAW", "REJECT"));
        String why = "MATCH".equals(d) ? Ops.blankToNull(note) : Ops.required(note, "note");
        String before = consignments.status(id);
        // Đóng task trước: các bước rút/từ chối huỷ mọi task còn mở của hồ sơ
        tasks.complete(taskId, staffId, d);
        jdbc.update("""
                update ops.consignment set premium_check_decision = ?, premium_check_note = ?, premium_checked_at = now(),
                       premium_checked_by = ?, updated_at = now() where consignment_id = ?""", d, why, staffId, id);
        switch (d) {
            case "MATCH" -> consignments.setStatus(id, "VERIFIED");
            case "ADJUST" -> {
                if (proposal == null || proposal.isEmpty()) {
                    throw Ops.badRequest("proposal is required for ADJUST");
                }
                createProposal(staffId, id, proposal, true);
            }
            case "WITHDRAW" -> consignments.withdrawAfterCheck(id);
            default -> {
                consignments.rejectAfterCheck(id, why);
                if (reputation != null) {
                    long seller = ((Number) consignments.row(id).get("seller_id")).longValue();
                    reputation.changeScore(seller, com.nexus.backend.reputation.ReputationRole.SELLER, -settings.premiumRejectPenalty,
                            "Hàng Premium bị từ chối: " + why, "CONSIGNMENT", Ops.id(Ops.CONSIGNMENT, id), "premium-reject:" + id);
                }
            }
        }
        audit.record(staffId, "PREMIUM_CHECK_" + d, "CONSIGNMENT", Ops.id(Ops.CONSIGNMENT, id), why, null,
                map("status", before), map("status", consignments.status(id), "decision", d));
        return appraisal(Ops.id(Ops.CONSIGNMENT, id));
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.reputation.ReputationService reputation;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.admin.FeeScheduleService feeSchedules;

    /** POST /staff/auction/consignments/{id}/reject: bắt buộc lý do, gửi cho chủ hàng */
    @Transactional
    public Map<String, Object> reject(long staffId, String consignmentId, String reason) {
        long id = Ops.parse(Ops.CONSIGNMENT, consignmentId);
        long taskId = tasks.requireHeld(TaskTypes.CONSIGNMENT_REQUEST, ConsignmentService.REF_TYPE, id, staffId);
        consignments.requireStatus(id, APPRAISABLE);
        String why = Ops.required(reason, "reason");
        String before = consignments.status(id);
        jdbc.update("update ops.consignment set status = 'REJECTED', reject_reason = ?, updated_at = now() where consignment_id = ?", why, id);
        jdbc.update("update ops.consignment_proposal set status = 'SUPERSEDED' where consignment_id = ? and status = 'ACTIVE'", id);
        tasks.complete(taskId, staffId, "REJECTED");
        audit.record(staffId, "CONSIGNMENT_REJECTED", "CONSIGNMENT", Ops.id(Ops.CONSIGNMENT, id), why, null,
                map("status", before), map("status", "REJECTED"));
        return appraisal(Ops.id(Ops.CONSIGNMENT, id));
    }

    private static BigDecimal positive(Map<String, Object> body, String field) {
        Object v = body == null ? null : body.get(field);
        if (v == null) {
            throw Ops.badRequest(field + " is required");
        }
        BigDecimal n;
        try {
            n = new BigDecimal(v.toString());
        } catch (NumberFormatException ex) {
            throw Ops.badRequest("Invalid " + field);
        }
        if (n.signum() <= 0) {
            throw Ops.badRequest(field + " must be positive");
        }
        return n;
    }

    private static BigDecimal optionalPositive(Map<String, Object> body, String field) {
        Object v = body == null ? null : body.get(field);
        return v == null || v.toString().isBlank() ? null : positive(body, field);
    }

    private static Map<String, Object> clean(Map<String, Object> m) {
        Map<String, Object> copy = new LinkedHashMap<>(m);
        copy.keySet().removeIf(k -> k.startsWith("_"));
        return copy;
    }
}
