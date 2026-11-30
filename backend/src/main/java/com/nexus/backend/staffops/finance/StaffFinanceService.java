package com.nexus.backend.staffops.finance;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Tài chính của nhóm FINANCE (SCRUM-556): giải ngân cho seller, đối soát COD, hoàn tiền khiếu nại, báo cáo doanh thu,
 * xác minh sự cố cổng thanh toán. Mọi thao tác tiền có audit cùng transaction và ghi sổ ví (Sprint 5 mục 5, 8).
 * Đặc tả v0.7 bỏ duyệt kép (Sprint 5 mục 3): một Staff FINANCE đề xuất là giải ngân luôn; không có bước người duyệt thứ hai.
 */
@Service
public class StaffFinanceService {

    private final JdbcTemplate jdbc;
    @org.springframework.beans.factory.annotation.Autowired
    private com.nexus.backend.staffops.support.ReturnSettlementService returns;
    @org.springframework.beans.factory.annotation.Autowired
    private com.nexus.backend.staffops.common.OpsSettings settings;
    private final OpsTasks tasks;
    private final StaffTaskService taskService;
    private final AuditService audit;
    private final long paymentWindowHours;

    public StaffFinanceService(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, OpsTasks tasks, StaffTaskService taskService, AuditService audit,
                               @Value("${app.cart.payment-window-hours:24}") long paymentWindowHours) {
        this.jdbc = opsJdbc.template();
        this.tasks = tasks;
        this.taskService = taskService;
        this.audit = audit;
        this.paymentWindowHours = paymentWindowHours;
    }

    // ===================================================================== giải ngân

    private List<Map<String, Object>> payoutRows(long viewerId) {
        return jdbc.query("""
                select py.*, coalesce(sp.full_name, su.user_name) as seller_name,
                       coalesce(pp.full_name, pu.user_name) as proposer, coalesce(rp.full_name, ru.user_name) as releaser,
                       exists(select 1 from commerce.cod_reconciliation r where r.order_id = py.order_id) as cod_reconciled,
                       exists(select 1 from ops.complaint c where c.order_id = py.order_id and c.status in ('NEW', 'AWAITING_RETURN')) as disputed
                from commerce.payout py
                join identity.users su on su.user_id = py.seller_id left join identity.profile sp on sp.user_id = py.seller_id
                left join identity.users pu on pu.user_id = py.proposed_by left join identity.profile pp on pp.user_id = py.proposed_by
                left join identity.users ru on ru.user_id = py.released_by left join identity.profile rp on rp.user_id = py.released_by
                order by py.created_at desc, py.payout_id desc""", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("payout_id", Ops.id(Ops.PAYOUT, rs.getLong("payout_id")));
            m.put("seller_name", rs.getString("seller_name"));
            m.put("product_name", rs.getString("product_name"));
            m.put("source", rs.getString("source"));
            m.put("gross_amount", rs.getBigDecimal("gross_amount"));
            m.put("platform_fee", rs.getBigDecimal("platform_fee"));
            m.put("seller_charges", rs.getBigDecimal("seller_charges"));
            m.put("net_amount", rs.getBigDecimal("net_amount"));
            m.put("status", rs.getString("status"));
            m.put("required_approvals", 1);
            List<Map<String, Object>> approvals = new ArrayList<>();
            if (rs.getObject("released_at") != null) {
                approvals.add(map("name", rs.getString("releaser"), "title", "Giải ngân", "at", rs.getObject("released_at", OffsetDateTime.class)));
            }
            m.put("approvals", approvals);
            long proposedBy = rs.getLong("proposed_by");
            m.put("proposed_by_me", !rs.wasNull() && proposedBy == viewerId);
            m.put("created_at", rs.getObject("created_at", OffsetDateTime.class));
            m.put("eligible_at", rs.getObject("eligible_at", OffsetDateTime.class));
            m.put("_delivered_at", rs.getObject("delivered_at", OffsetDateTime.class));
            m.put("_payment_method", rs.getString("payment_method"));
            m.put("_commission_rate", rs.getBigDecimal("commission_rate"));
            m.put("_hold_reason", rs.getString("hold_reason"));
            m.put("_released_at", rs.getObject("released_at", OffsetDateTime.class));
            m.put("_cod_reconciled", rs.getBoolean("cod_reconciled"));
            m.put("_disputed", rs.getBoolean("disputed"));
            m.put("_id", rs.getLong("payout_id"));
            m.put("_order_id", rs.getLong("order_id"));
            m.put("_seller_id", rs.getLong("seller_id"));
            return m;
        });
    }

    @Transactional(readOnly = true)
    public Map<String, Object> dashboard(long viewerId) {
        List<Map<String, Object>> payouts = payoutRows(viewerId);
        OffsetDateTime monthStart = Ops.startOfTodayVn().withDayOfMonth(1);
        List<Map<String, Object>> eligible = payouts.stream().filter(p -> "ELIGIBLE".equals(p.get("status"))).toList();
        List<Map<String, Object>> held = payouts.stream().filter(p -> "ON_HOLD".equals(p.get("status"))).toList();
        List<Map<String, Object>> cod = codRows();
        List<Map<String, Object>> codPending = cod.stream().filter(c -> !"RECONCILED".equals(c.get("status"))).toList();
        return map(
                "kpis", map(
                        "pending_payout_amount", sum(eligible, "net_amount"),
                        "pending_payout_count", eligible.size(),
                        "held_amount", sum(held, "net_amount"),
                        "held_count", held.size(),
                        "cod_pending_amount", sum(codPending, "cod_amount"),
                        "cod_pending_orders", codPending.size(),
                        "released_month_amount", sum(payouts.stream().filter(p -> p.get("_released_at") != null
                                && !((OffsetDateTime) p.get("_released_at")).isBefore(monthStart)).toList(), "net_amount")),
                "priority_payouts", eligible.stream().limit(5).map(StaffFinanceService::clean).toList(),
                "cod_batches", codBatches(cod),
                "dual_approval_threshold", null);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> payouts(long viewerId, String status, String source, String q, Integer page, Integer size) {
        String st = Ops.oneOf(status == null ? "ALL" : status, "status", List.of("ALL", "PENDING_APPROVAL", "ELIGIBLE", "ON_HOLD", "RELEASED"));
        String src = Ops.oneOf(source, "source", List.of("AUCTION", "DIRECT_SALE"));
        int p = Ops.page(page);
        int sz = Ops.size(size);
        String keyword = Ops.blankToNull(q);
        List<Map<String, Object>> base = payoutRows(viewerId).stream()
                .filter(x -> !"NOT_ELIGIBLE".equals(x.get("status")))
                .filter(x -> src == null || src.equals(x.get("source")))
                .filter(x -> Ops.matches(keyword, (String) x.get("seller_name"), (String) x.get("product_name"), (String) x.get("payout_id")))
                .toList();
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("ALL", base.size());
        for (String s : List.of("PENDING_APPROVAL", "ELIGIBLE", "ON_HOLD", "RELEASED")) {
            counts.put(s, base.stream().filter(x -> s.equals(x.get("status"))).count());
        }
        List<Map<String, Object>> rows = base.stream().filter(x -> "ALL".equals(st) || st.equals(x.get("status")))
                .map(StaffFinanceService::clean).toList();
        return map("data", Ops.slice(rows, p, sz), "pagination", Ops.pagination(p, sz, rows.size()), "counts", counts);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> payout(long viewerId, String payoutId) {
        long id = Ops.parse(Ops.PAYOUT, payoutId);
        Map<String, Object> m = payoutRows(viewerId).stream().filter(x -> ((Long) x.get("_id")) == id).findFirst().orElseThrow(Ops::notFound);
        OffsetDateTime delivered = (OffsetDateTime) m.get("_delivered_at");
        OffsetDateTime eligibleAt = (OffsetDateTime) m.get("eligible_at");
        boolean cod = "COD".equals(m.get("_payment_method"));
        List<Map<String, Object>> conditions = new ArrayList<>();
        conditions.add(map("key", "HOLD_PERIOD", "label", "Hết thời gian giữ tiền sau giao hàng",
                "detail", "Đủ điều kiện từ " + eligibleAt.atZoneSameInstant(Ops.VN).toLocalDate(), "met", !Ops.now().isBefore(eligibleAt)));
        conditions.add(map("key", "NO_DISPUTE", "label", "Không có khiếu nại đang mở",
                "detail", Boolean.TRUE.equals(m.get("_disputed")) ? "Đơn đang có khiếu nại" : "Không có khiếu nại", "met", !Boolean.TRUE.equals(m.get("_disputed"))));
        if (cod) {
            conditions.add(map("key", "COD_RECONCILED", "label", "Đã đối soát tiền thu hộ COD",
                    "detail", Boolean.TRUE.equals(m.get("_cod_reconciled")) ? "Đã đối soát" : "Chờ đối soát", "met", Boolean.TRUE.equals(m.get("_cod_reconciled"))));
        }
        Map<String, Object> d = clean(m);
        d.put("delivered_at", delivered);
        d.put("payment_method", m.get("_payment_method"));
        d.put("conditions", conditions);
        d.put("commission_rate", m.get("_commission_rate"));
        d.put("commission", m.get("platform_fee"));
        d.put("infra_fee", BigDecimal.ZERO);
        d.put("order_id", Ops.id(Ops.ORDER, (Long) m.get("_order_id")));
        d.put("lines", payoutLines((Long) m.get("_order_id"), (Long) m.get("_seller_id")));
        d.put("fees", feeBreakdown(m));
        // Mã đơn / khiếu nại trả theo định dạng công khai (ORD-007, CMP-045) như các màn khác, FE hiện nguyên
        d.put("seller_charge_details", jdbc.query("""
                select charge_id, kind, amount, order_id, complaint_id, settled_at
                from commerce.seller_charge where settled_payout_id=? order by charge_id""", (rs, n) -> {
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("charge_id", rs.getLong("charge_id"));
            c.put("kind", rs.getString("kind"));
            c.put("amount", rs.getBigDecimal("amount"));
            c.put("order_id", Ops.id(Ops.ORDER, rs.getObject("order_id", Long.class)));
            c.put("complaint_id", Ops.id(Ops.COMPLAINT, rs.getObject("complaint_id", Long.class)));
            c.put("settled_at", rs.getObject("settled_at", OffsetDateTime.class));
            return c;
        }, id));
        d.put("payee_account", "Ví Luna Cyana của người bán");
        d.put("debit_account", "Tài khoản tạm giữ Nexus");
        d.put("ledger", map("from", "Tạm giữ tiền bán hàng", "to", "Ví người bán"));
        d.put("interbank_fee", BigDecimal.ZERO);
        d.put("period_label", "Tháng " + delivered.atZoneSameInstant(Ops.VN).getMonthValue() + "/" + delivered.atZoneSameInstant(Ops.VN).getYear());
        d.put("over_standard_limit", false);
        d.put("hold_reason", m.get("_hold_reason"));
        d.put("released_at", m.get("_released_at"));
        // Ai đang giữ task duyệt khoản này (còn lease): giao diện chỉ mời người giữ task thao tác, đồng nghiệp chỉ xem
        d.put("task_holder", jdbc.query("""
                select coalesce(p.full_name, u.user_name) as name, t.assignee_id = ? as me from ops.staff_task t
                join identity.users u on u.user_id = t.assignee_id left join identity.profile p on p.user_id = t.assignee_id
                where t.task_type = ? and t.ref_type = 'PAYOUT' and t.ref_id = ? and t.status = 'IN_PROGRESS'
                  and (t.lease_expires_at is null or t.lease_expires_at > now())
                order by t.task_id desc limit 1""",
                rs -> rs.next() ? map("name", rs.getString("name"), "me", rs.getBoolean("me")) : null,
                viewerId, TaskTypes.PAYOUT_APPROVAL, id));
        return d;
    }

    /**
     * Từng món của người bán trong đơn được tính vào khoản giải ngân: số lượng x đơn giá (giá chốt phiên / giá Mua ngay /
     * giá niêm yết), trừ phần đã hoàn cho Buyer theo Return. Cùng công thức gross của StaffWorkGenerator.payouts().
     */
    private List<Map<String, Object>> payoutLines(long orderId, long sellerId) {
        return jdbc.query("""
                select p.product_name, coalesce(op.quantity, 1) as quantity, op.unit_price, op.auction_id, op.source_type,
                       coalesce((select sum(c.quantity) from ops.complaint c where c.order_id = op.order_id and c.product_id = op.product_id
                                 and c.status = 'REFUNDED'), 0) as refunded_qty
                from trading.order_product op
                join catalog.product p on p.product_id = op.product_id
                join catalog.inventory i on i.inventory_id = coalesce(op.inventory_id,
                     (select min(ii.inventory_id) from catalog.inventory ii where ii.product_id = op.product_id))
                where op.order_id = ? and i.user_id = ?
                order by op.order_product_id""", (rs, i) -> {
            int qty = rs.getInt("quantity");
            int refunded = Math.min(qty, rs.getInt("refunded_qty"));
            BigDecimal unit = rs.getBigDecimal("unit_price");
            long auction = rs.getLong("auction_id");
            boolean isAuction = !rs.wasNull();
            String kind = !isAuction ? "Giá niêm yết" : "BUY_NOW".equals(rs.getString("source_type")) ? "Giá Mua ngay" : "Giá chốt phiên";
            Map<String, Object> line = new LinkedHashMap<>();
            line.put("product_name", rs.getString("product_name"));
            line.put("price_kind", kind);
            line.put("auction_id", isAuction ? PublicId.format(PublicId.AUCTION, auction) : null);
            line.put("quantity", qty);
            line.put("unit_price", unit);
            line.put("refunded_quantity", refunded);
            line.put("amount", unit.multiply(BigDecimal.valueOf(qty - refunded)));
            return line;
        }, orderId, sellerId);
    }

    /**
     * Các khoản trừ trước khi trả Seller, tách đúng như cách tính: đấu giá = hoa hồng % giá chốt (BR-FEE-04);
     * Mua trên sàn = phần % tiền hàng + phí cố định mỗi đơn (BR-FP-02). Tổng luôn bằng platform_fee đã chốt.
     */
    private List<Map<String, Object>> feeBreakdown(Map<String, Object> m) {
        List<Map<String, Object>> fees = new ArrayList<>(platformFeeBreakdown(m));
        BigDecimal charges = (BigDecimal) m.get("seller_charges");
        if (charges != null && charges.signum() > 0) {
            fees.add(map("label", "Khấu trừ phí trả hàng của người bán", "amount", charges));
        }
        return fees;
    }

    private List<Map<String, Object>> platformFeeBreakdown(Map<String, Object> m) {
        BigDecimal fee = (BigDecimal) m.get("platform_fee");
        BigDecimal rate = (BigDecimal) m.get("_commission_rate");
        String pct = rate.movePointRight(2).stripTrailingZeros().toPlainString() + "%";
        if (!"DIRECT_SALE".equals(m.get("source"))) {
            return List.of(map("label", "Hoa hồng đấu giá " + pct + " giá chốt", "amount", fee));
        }
        // Phí cố định lấy từ cấu hình (app.order.direct-sale.platform-fee-fixed); phần còn lại là phần % đã chốt trên đơn
        BigDecimal fixed = settings.directFixedFee.min(fee);
        BigDecimal ratePart = fee.subtract(fixed);
        if (fixed.signum() <= 0) {
            return List.of(map("label", "Phí nền tảng " + pct + " tiền hàng", "amount", fee));
        }
        return List.of(map("label", "Phí nền tảng " + pct + " tiền hàng", "amount", ratePart),
                map("label", "Phí cố định mỗi đơn", "amount", fixed));
    }

    /**
     * Đề xuất = giải ngân luôn (không duyệt kép, Sprint 5 mục 3). Khoản phải ELIGIBLE; task PAYOUT_APPROVAL OPEN thì người gọi
     * nhận rồi đóng, task do người khác giữ thì 409. Tiền cộng vào ví seller và ghi sổ PAYOUT; gọi lặp không cộng hai lần.
     */
    @Transactional
    public Map<String, Object> release(long staffId, String payoutId) {
        long id = Ops.parse(Ops.PAYOUT, payoutId);
        List<Map<String, Object>> rows = jdbc.queryForList("select * from commerce.payout where payout_id = ? for update", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> p = rows.get(0);
        if (!"ELIGIBLE".equals(p.get("status"))) {
            throw Ops.conflict("Payout is not eligible for release");
        }
        // FIN-NEW-01: tính lại đủ điều kiện ngay lúc giải ngân (COD đã đối soát, hết giữ tiền, không khiếu nại mở)
        if (!eligibleNow(id)) {
            throw Ops.conflict("Khoản " + Ops.id(Ops.PAYOUT, id)
                    + " chưa đủ điều kiện giải ngân (COD chưa đối soát, còn khiếu nại hoặc chưa hết thời gian giữ tiền)");
        }
        Long taskId = tasks.activeTaskId(TaskTypes.PAYOUT_APPROVAL, "PAYOUT", id);
        if (taskId != null) {
            String taskStatus = jdbc.queryForObject("select status from ops.staff_task where task_id = ?", String.class, taskId);
            if (StaffTask.OPEN.equals(taskStatus)) {
                taskService.claim(taskId, staffId);
            }
            tasks.complete(taskId, staffId, "RELEASED");
        }
        long seller = ((Number) p.get("seller_id")).longValue();
        BigDecimal net = (BigDecimal) p.get("net_amount");
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 0, 0) on conflict (user_id) do nothing", seller);
        long wallet = jdbc.queryForObject("select wallet_id from commerce.wallet where user_id = ? for update", Long.class, seller);
        jdbc.update("update commerce.wallet set balance = balance + ? where wallet_id = ?", net, wallet);
        jdbc.update("insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status, order_id) values (?, 'PAYOUT', ?, 'SUCCESS', ?)",
                wallet, net, p.get("order_id"));
        jdbc.update("""
                update commerce.payout set status = 'RELEASED', proposed_by = coalesce(proposed_by, ?), proposed_at = coalesce(proposed_at, now()),
                       released_by = ?, released_at = now(), hold_reason = null where payout_id = ?""", staffId, staffId, id);
        audit.record(staffId, "PAYOUT_RELEASED", "PAYOUT", Ops.id(Ops.PAYOUT, id), null, null,
                map("status", "ELIGIBLE"), map("status", "RELEASED", "net_amount", net, "seller_id", PublicId.format(PublicId.USER, seller)));
        return payout(staffId, Ops.id(Ops.PAYOUT, id));
    }

    /** Không còn bước người duyệt thứ hai (Đặc tả v0.7) */
    public Map<String, Object> approve() {
        throw Ops.conflict("No second approval step: payouts are released directly (spec v0.7)");
    }

    private boolean eligibleNow(long payoutId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "select " + PayoutEligibility.SQL + " from commerce.payout py where py.payout_id = ?", Boolean.class, payoutId));
    }

    /** Lý do giữ do hệ thống đặt khi có khiếu nại; chỉ luồng khiếu nại được gỡ (không gỡ tay) */
    static final String COMPLAINT_HOLD = "Đơn đang có khiếu nại";

    /**
     * FIN-01: thao tác trên khoản giải ngân phải do người giữ task PAYOUT_APPROVAL làm (đồng nghiệp chỉ đọc).
     * Task còn OPEN thì người gọi nhận luôn; task của người khác thì 409.
     */
    private void requirePayoutTask(long staffId, long payoutId) {
        Long taskId = tasks.activeTaskId(TaskTypes.PAYOUT_APPROVAL, "PAYOUT", payoutId);
        if (taskId == null) {
            return;
        }
        String taskStatus = jdbc.queryForObject("select status from ops.staff_task where task_id = ? for update", String.class, taskId);
        // FIN-01: đồng nghiệp đang giữ task (còn lease) -> báo rõ ai đang xử lý thay vì lỗi lease chung
        List<String> holder = jdbc.queryForList("""
                select coalesce(p.full_name, u.user_name) from ops.staff_task t
                join identity.users u on u.user_id = t.assignee_id left join identity.profile p on p.user_id = t.assignee_id
                where t.task_id = ? and t.status = 'IN_PROGRESS' and t.assignee_id <> ?
                  and (t.lease_expires_at is null or t.lease_expires_at > now())""", String.class, taskId, staffId);
        if (!holder.isEmpty()) {
            throw Ops.conflict("Khoản " + Ops.id(Ops.PAYOUT, payoutId) + " đang do " + holder.get(0)
                    + " xử lý; chỉ người đang giữ task mới tạm giữ / bỏ giữ được");
        }
        if (StaffTask.OPEN.equals(taskStatus)) {
            taskService.claim(taskId, staffId);
        }
        tasks.requireHeld(TaskTypes.PAYOUT_APPROVAL, "PAYOUT", payoutId, staffId);
    }

    /** Giữ lại khoản giải ngân (bắt buộc lý do). Task vẫn thuộc người giữ để xử lý tiếp (bỏ giữ rồi giải ngân). */
    @Transactional
    public Map<String, Object> hold(long staffId, String payoutId, String reason) {
        long id = Ops.parse(Ops.PAYOUT, payoutId);
        String why = Ops.required(reason, "reason");
        List<String> status = jdbc.queryForList("select status from commerce.payout where payout_id = ? for update", String.class, id);
        if (status.isEmpty()) {
            throw Ops.notFound();
        }
        if (!List.of("NOT_ELIGIBLE", "ELIGIBLE").contains(status.get(0))) {
            throw Ops.conflict("Payout cannot be held in its current status");
        }
        requirePayoutTask(staffId, id);
        jdbc.update("update commerce.payout set status = 'ON_HOLD', hold_reason = ? where payout_id = ?", why, id);
        audit.record(staffId, "PAYOUT_HELD", "PAYOUT", Ops.id(Ops.PAYOUT, id), why, null, map("status", status.get(0)), map("status", "ON_HOLD"));
        return payout(staffId, Ops.id(Ops.PAYOUT, id));
    }

    /**
     * Bỏ tạm giữ do Finance đặt tay (FIN-01: trước đây không có đường khôi phục). Khoản giữ vì khiếu nại chỉ được gỡ khi khiếu nại
     * kết thúc. Trở về ELIGIBLE nếu đã qua thời gian giữ tiền, chưa thì NOT_ELIGIBLE.
     */
    @Transactional
    public Map<String, Object> unhold(long staffId, String payoutId, String note) {
        long id = Ops.parse(Ops.PAYOUT, payoutId);
        String why = Ops.required(note, "reason");
        List<Map<String, Object>> rows = jdbc.queryForList("select status, hold_reason, order_id from commerce.payout where payout_id = ? for update", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> p = rows.get(0);
        if (!"ON_HOLD".equals(p.get("status"))) {
            throw Ops.conflict("Payout is not on hold");
        }
        boolean openComplaint = p.get("order_id") != null && jdbc.queryForObject(
                "select count(*) from ops.complaint where order_id = ? and status in ('NEW', 'AWAITING_RETURN')", Long.class, p.get("order_id")) > 0;
        if (COMPLAINT_HOLD.equals(p.get("hold_reason")) || openComplaint) {
            throw Ops.conflict("Payout is held by an open complaint; it is released when the complaint ends");
        }
        requirePayoutTask(staffId, id);
        // FIN-NEW-01: bỏ giữ không được mở khoá khoản chưa đủ điều kiện (vd. COD chưa đối soát) - dùng cùng điều kiện với bộ sinh việc
        String next = jdbc.queryForObject("""
                update commerce.payout py set status = case when %s then 'ELIGIBLE' else 'NOT_ELIGIBLE' end, hold_reason = null
                where py.payout_id = ? returning py.status""".formatted(PayoutEligibility.SQL), String.class, id);
        if ("ELIGIBLE".equals(next)) {
            tasks.open(TaskTypes.PAYOUT_APPROVAL, "PAYOUT", id, settings.slaPayout);
        }
        audit.record(staffId, "PAYOUT_UNHELD", "PAYOUT", Ops.id(Ops.PAYOUT, id), why, null, map("status", "ON_HOLD"), map("status", next));
        return payout(staffId, Ops.id(Ops.PAYOUT, id));
    }

    // ===================================================================== COD

    private List<Map<String, Object>> codRows() {
        return jdbc.query("""
                select o.order_id, o.total_amount, s.tracking_number, s.carrier_name, s.delivered_at, s.cod_amount,
                       r.received_amount, r.reconciled_at,
                       (select coalesce(sp.full_name, su.user_name) from trading.order_product op join catalog.inventory i on i.product_id = op.product_id
                        join identity.users su on su.user_id = i.user_id left join identity.profile sp on sp.user_id = i.user_id
                        where op.order_id = o.order_id order by op.order_product_id limit 1) as seller_name
                from commerce.orders o
                join commerce.payment pm on pm.order_id = o.order_id
                join commerce.payment_method mt on mt.method_id = pm.method_id and mt.provider_code = 'COD'
                join logistics.shipment s on s.order_id = o.order_id and s.delivered_at is not null
                left join commerce.cod_reconciliation r on r.order_id = o.order_id
                order by s.delivered_at desc, o.order_id desc""", (rs, i) -> {
            BigDecimal cod = rs.getBigDecimal("cod_amount") == null ? rs.getBigDecimal("total_amount") : rs.getBigDecimal("cod_amount");
            BigDecimal received = rs.getBigDecimal("received_amount");
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("order_id", Ops.id(Ops.ORDER, rs.getLong("order_id")));
            m.put("tracking_code", rs.getString("tracking_number"));
            m.put("carrier", rs.getString("carrier_name"));
            m.put("seller_name", rs.getString("seller_name"));
            m.put("delivered_at", rs.getObject("delivered_at", OffsetDateTime.class));
            m.put("cod_amount", cod);
            m.put("received_amount", received == null ? cod : received);
            m.put("status", received != null ? "RECONCILED" : "PENDING");
            m.put("reconciled_at", rs.getObject("reconciled_at", OffsetDateTime.class));
            return m;
        });
    }

    private List<Map<String, Object>> codBatches(List<Map<String, Object>> cod) {
        Map<String, List<Map<String, Object>>> groups = new LinkedHashMap<>();
        for (Map<String, Object> c : cod) {
            String day = ((OffsetDateTime) c.get("delivered_at")).atZoneSameInstant(Ops.VN).toLocalDate().toString();
            groups.computeIfAbsent(c.get("carrier") + "|" + day, k -> new ArrayList<>()).add(c);
        }
        List<Map<String, Object>> batches = new ArrayList<>();
        groups.forEach((key, list) -> {
            boolean done = list.stream().allMatch(c -> "RECONCILED".equals(c.get("status")));
            batches.add(map("batch_id", key.replace('|', '-'), "carrier", key.split("\\|")[0], "period_label", key.split("\\|")[1],
                    "order_count", list.size(), "amount", sum(list, "cod_amount"), "status", done ? "RECONCILED" : "MATCHED"));
        });
        return batches.stream().limit(6).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> codOrders(String tab, String from, String to, String q, Integer page, Integer size) {
        String t = Ops.oneOf(tab == null ? "PENDING" : tab, "tab", List.of("PENDING", "RECONCILED"));
        int p = Ops.page(page);
        int sz = Ops.size(size);
        LocalDate f = date(from, "from");
        LocalDate tt = date(to, "to");
        String keyword = Ops.blankToNull(q);
        List<Map<String, Object>> base = codRows().stream()
                .filter(c -> {
                    LocalDate day = ((OffsetDateTime) c.get("delivered_at")).atZoneSameInstant(Ops.VN).toLocalDate();
                    return (f == null || !day.isBefore(f)) && (tt == null || !day.isAfter(tt));
                })
                .filter(c -> Ops.matches(keyword, (String) c.get("order_id"), (String) c.get("tracking_code"), (String) c.get("seller_name")))
                .toList();
        Map<String, Object> counts = map("PENDING", base.stream().filter(c -> !"RECONCILED".equals(c.get("status"))).count(),
                "RECONCILED", base.stream().filter(c -> "RECONCILED".equals(c.get("status"))).count());
        List<Map<String, Object>> rows = base.stream().filter(c -> "RECONCILED".equals(t) == "RECONCILED".equals(c.get("status"))).toList();
        return map("data", Ops.slice(rows, p, sz), "pagination", Ops.pagination(p, sz, rows.size()), "counts", counts);
    }

    /** Đối soát COD: ghi nhận tiền đã thu, Payment chuyển SUCCESS (Sprint 5 mục 7). Đơn đã đối soát bỏ qua (idempotent) */
    @Transactional
    public Map<String, Object> reconcile(long staffId, List<String> orderIds) {
        if (orderIds == null || orderIds.isEmpty()) {
            throw Ops.badRequest("order_ids must not be empty");
        }
        int count = 0;
        BigDecimal total = BigDecimal.ZERO;
        Map<String, Map<String, Object>> cod = new LinkedHashMap<>();
        codRows().forEach(c -> cod.put((String) c.get("order_id"), c));
        for (String raw : orderIds) {
            long id = Ops.parse(Ops.ORDER, raw);
            Map<String, Object> c = cod.get(Ops.id(Ops.ORDER, id));
            if (c == null) {
                throw Ops.notFound();
            }
            BigDecimal amount = (BigDecimal) c.get("cod_amount");
            int inserted = jdbc.update("""
                    insert into commerce.cod_reconciliation (order_id, received_amount, reconciled_by) values (?, ?, ?)
                    on conflict (order_id) do nothing""", id, amount, staffId);
            if (inserted == 0) {
                continue;
            }
            // Thanh toán thành công ghi 'SUCCESS' như CheckoutRepository
            jdbc.update("update commerce.payment set status = 'SUCCESS', paid_at = coalesce(paid_at, now()) where order_id = ? and status <> 'SUCCESS'", id);
            // COD chỉ PAID sau đối soát (BR-COD-01); đơn có cộng nợ cũ của Buyer thì khoản nợ đó coi như đã thu
            jdbc.update("update commerce.orders set payment_status = 'PAID' where order_id = ? and payment_status <> 'PAID'", id);
            jdbc.update("""
                    update commerce.buyer_debt d set status = 'SETTLED', settled_order_id = ?, settled_at = now()
                    where d.reserved_order_id = ? and d.status = 'OPEN'""", id, id);
            audit.record(staffId, "COD_RECONCILED", "ORDER", Ops.id(Ops.ORDER, id), null, null, null, map("received_amount", amount));
            count++;
            total = total.add(amount);
        }
        return map("reconciled_count", count, "reconciled_amount", total);
    }

    // ===================================================================== hoàn tiền khiếu nại

    @Transactional(readOnly = true)
    public List<Map<String, Object>> refundClaims() {
        return jdbc.query("""
                select c.complaint_id, c.decision_note, c.decision_at, p.product_name, coalesce(bp.full_name, bu.user_name) as buyer_name,
                       o.total_amount, op.unit_price, o.shipping_fee, c.quantity, c.return_to,
                       (select coalesce(sum(x.quantity), 0) from trading.order_product x where x.order_id = c.order_id) as order_quantity,
                       (select coalesce(sum(o2.quantity), 0) from ops.complaint o2
                        where o2.order_id = c.order_id and o2.status = 'REFUNDED' and o2.complaint_id <> c.complaint_id) as refunded_qty,
                       (select mt.method_name from commerce.payment pm join commerce.payment_method mt on mt.method_id = pm.method_id
                        where pm.order_id = c.order_id order by pm.payment_id desc limit 1) as method
                from ops.complaint c
                left join ops.return_package r on r.complaint_id = c.complaint_id
                join catalog.product p on p.product_id = c.product_id
                join identity.users bu on bu.user_id = c.buyer_id left join identity.profile bp on bp.user_id = c.buyer_id
                join commerce.orders o on o.order_id = c.order_id
                left join trading.order_product op on op.order_id = c.order_id and op.product_id = c.product_id
                where c.status = 'AWAITING_RETURN'
                  and ((c.return_to = 'WAREHOUSE' and r.stage = 'COMPLETED' and r.resolution <> 'ESCALATED')
                       or (c.return_to = 'SELLER' and c.returned_at is not null and c.return_condition_ok))
                  and not exists (select 1 from commerce.complaint_refund f where f.complaint_id = c.complaint_id)
                order by coalesce(r.completed_at, c.returned_at), c.complaint_id""", (rs, i) -> {
            // Hoàn đúng phần trả theo tiền Buyer đã trả (gồm VAT, REF-NEW-01); yêu cầu làm đủ cả đơn nhận phần còn lại kèm ship lượt đi
            int qty = rs.getInt("quantity");
            long claimId = rs.getLong("complaint_id");
            ClaimRefund.Amount refund = ClaimRefund.of(jdbc, claimId);
            Map<String, Object> task = jdbc.query("""
                    select task_id, status, assignee_id, lease_expires_at from ops.staff_task
                    where task_type = 'REFUND_APPROVAL' and ref_type = 'COMPLAINT' and ref_id = ?
                      and status in ('OPEN','IN_PROGRESS') order by task_id desc limit 1""", r -> r.next()
                    ? map("task_id", PublicId.format(StaffTaskService.TASK_PREFIX, r.getLong("task_id")),
                        "status", r.getString("status"), "assignee_id", r.getObject("assignee_id") == null ? null : String.valueOf(r.getLong("assignee_id")),
                        "lease_expires_at", r.getObject("lease_expires_at", OffsetDateTime.class)) : null, claimId);
            return map("claim_id", Ops.id(Ops.COMPLAINT, claimId), "task", task,
                    "buyer_name", rs.getString("buyer_name"),
                    "product_name", rs.getString("product_name"),
                    "payment_method_label", rs.getString("method") == null ? "Ví Luna Cyana" : rs.getString("method"),
                    "order_value", rs.getBigDecimal("total_amount"),
                    "proposed_amount", refund.total(),
                    "resolution_note", rs.getString("decision_note"),
                    "quantity", qty,
                    "return_to", rs.getString("return_to"),
                    "accepted_at", rs.getObject("decision_at", OffsetDateTime.class));
        });
    }

    /** Hoàn tiền vào ví người mua (một lần cho mỗi khiếu nại), ghi sổ REFUND, khiếu nại chuyển REFUNDED */
    @Transactional
    public Map<String, Object> recordRefund(long staffId, String claimId, BigDecimal amount, String note) {
        long id = Ops.parse(Ops.COMPLAINT, Ops.required(claimId, "claim_id"));
        long taskId = tasks.requireHeld(TaskTypes.REFUND_APPROVAL, "COMPLAINT", id, staffId);
        // Khoá đơn trước: hai yêu cầu của cùng đơn hoàn đồng thời không thể cùng bỏ sót (hoặc cùng nhận) phí ship
        jdbc.queryForList("select o.order_id from commerce.orders o join ops.complaint c on c.order_id = o.order_id where c.complaint_id = ? for update of o",
                Long.class, id);
        jdbc.queryForList("select complaint_id from ops.complaint where complaint_id = ? for update", Long.class, id);
        Map<String, Object> claim = refundClaims().stream().filter(c -> Ops.id(Ops.COMPLAINT, id).equals(c.get("claim_id")))
                .findFirst().orElseThrow(() -> Ops.conflict("Claim is not waiting for a refund"));
        if (amount == null || amount.signum() <= 0) {
            throw Ops.badRequest("amount must be positive");
        }
        if (amount.compareTo((BigDecimal) claim.get("proposed_amount")) != 0) {
            throw Ops.badRequest("Số tiền hoàn phải bằng đúng số tiền được duyệt");
        }
        long buyer = jdbc.queryForObject("select buyer_id from ops.complaint where complaint_id = ?", Long.class, id);
        long refundId = jdbc.queryForObject("""
                insert into commerce.complaint_refund (complaint_id, buyer_id, amount, note, recorded_by) values (?, ?, ?, ?, ?)
                returning refund_id""", Long.class, id, buyer, amount, Ops.blankToNull(note), staffId);
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 0, 0) on conflict (user_id) do nothing", buyer);
        long wallet = jdbc.queryForObject("select wallet_id from commerce.wallet where user_id = ? for update", Long.class, buyer);
        jdbc.update("update commerce.wallet set balance = balance + ? where wallet_id = ?", amount, wallet);
        jdbc.update("insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status) values (?, 'REFUND', ?, 'SUCCESS')", wallet, amount);
        jdbc.update("update ops.complaint set status = 'REFUNDED', updated_at = now() where complaint_id = ?", id);
        jdbc.update("update commerce.orders set payment_status = 'REFUNDED' where order_id = (select order_id from ops.complaint where complaint_id = ?)"
                + " and not exists (select 1 from trading.order_product x where x.order_id = commerce.orders.order_id"
                + " and x.quantity > coalesce((select sum(c.quantity) from ops.complaint c where c.order_id = x.order_id"
                + " and c.product_id = x.product_id and c.status = 'REFUNDED'), 0))", id);
        BigDecimal feeRefund = returns.applyRefund(id);
        tasks.complete(taskId, staffId, "REFUNDED");
        audit.record(staffId, "REFUND_RECORDED", "COMPLAINT", Ops.id(Ops.COMPLAINT, id), Ops.blankToNull(note), null, null,
                map("refund_id", Ops.id(Ops.REFUND, refundId), "amount", amount, "fee_refund", feeRefund));
        return map("refund_id", Ops.id(Ops.REFUND, refundId), "claim_id", Ops.id(Ops.COMPLAINT, id), "buyer_name", claim.get("buyer_name"),
                "amount", amount, "fee_refund", feeRefund, "status", "REFUNDED", "recorded_at", Ops.now());
    }

    // ===================================================================== báo cáo doanh thu

    /**
     * Doanh thu nền tảng theo ngày (giờ Việt Nam) từ dữ liệu thật: hoa hồng giải ngân (bán trực tiếp / đấu giá, ghi nhận khi
     * giải ngân) và phí dịch vụ ký gửi đã thu. "change" so với kỳ trước cùng độ dài.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> revenue(String from, String to) {
        LocalDate f = date(Ops.required(from, "from"), "from");
        LocalDate t = date(Ops.required(to, "to"), "to");
        if (t.isBefore(f) || ChronoUnit.DAYS.between(f, t) > 366) {
            throw Ops.badRequest("Invalid range");
        }
        Map<LocalDate, BigDecimal[]> days = daily(f, t);
        long length = ChronoUnit.DAYS.between(f, t) + 1;
        Map<LocalDate, BigDecimal[]> previous = daily(f.minusDays(length), f.minusDays(1));
        BigDecimal[] cur = totals(days);
        BigDecimal[] prev = totals(previous);
        List<Map<String, Object>> daily = new ArrayList<>();
        days.forEach((d, v) -> daily.add(map("date", d.toString(), "direct_fee", v[0], "auction_commission", v[1],
                "consignment_fee", v[2], "total", v[0].add(v[1]).add(v[2]))));
        return map("from", f.toString(), "to", t.toString(),
                "total", metric(cur[0].add(cur[1]).add(cur[2]), prev[0].add(prev[1]).add(prev[2])),
                "direct_fee", metric(cur[0], prev[0]),
                "auction_commission", metric(cur[1], prev[1]),
                "consignment_fee", metric(cur[2], prev[2]),
                "daily", daily);
    }

    private Map<LocalDate, BigDecimal[]> daily(LocalDate from, LocalDate to) {
        Map<LocalDate, BigDecimal[]> days = new LinkedHashMap<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            days.put(d, new BigDecimal[] {BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO});
        }
        OffsetDateTime start = from.atStartOfDay(Ops.VN).toOffsetDateTime();
        OffsetDateTime end = to.plusDays(1).atStartOfDay(Ops.VN).toOffsetDateTime();
        jdbc.query("""
                select (released_at at time zone 'Asia/Ho_Chi_Minh')::date as d, source, sum(platform_fee) as fee
                from commerce.payout where status = 'RELEASED' and released_at >= ? and released_at < ? group by 1, 2""", rs -> {
            BigDecimal[] v = days.get(rs.getObject("d", LocalDate.class));
            if (v != null) {
                v["AUCTION".equals(rs.getString("source")) ? 1 : 0] = v["AUCTION".equals(rs.getString("source")) ? 1 : 0].add(rs.getBigDecimal("fee"));
            }
        }, start, end);
        // wallet_transaction không có cột thời gian: phí ký gửi tính theo thời điểm trả phí của hồ sơ
        jdbc.query("""
                select (c.fee_paid_at at time zone 'Asia/Ho_Chi_Minh')::date as d, sum(p.service_fee) as fee
                from ops.consignment c
                join ops.consignment_proposal p on p.consignment_id = c.consignment_id and p.status = 'ACCEPTED'
                where c.fee_paid_at >= ? and c.fee_paid_at < ? and p.service_fee > 0 group by 1""", rs -> {
            BigDecimal[] v = days.get(rs.getObject("d", LocalDate.class));
            if (v != null) {
                v[2] = v[2].add(rs.getBigDecimal("fee"));
            }
        }, start, end);
        return days;
    }

    private static BigDecimal[] totals(Map<LocalDate, BigDecimal[]> days) {
        BigDecimal[] t = {BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO};
        days.values().forEach(v -> {
            for (int i = 0; i < 3; i++) {
                t[i] = t[i].add(v[i]);
            }
        });
        return t;
    }

    private static Map<String, Object> metric(BigDecimal value, BigDecimal previous) {
        Double change = previous.signum() == 0 ? null
                : value.subtract(previous).divide(previous, 4, RoundingMode.HALF_UP).doubleValue();
        return map("value", value, "change", change);
    }

    // ===================================================================== sự cố cổng thanh toán

    @Transactional(readOnly = true)
    public List<Map<String, Object>> incidents() {
        List<Map<String, Object>> cases = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList("""
                select i.*, a.hammer_price, a.end_time, a.closed_at, a.payment_clock_at, p.product_name,
                       (select d.required_amount from auction.auction_deposit d where d.auction_id = a.auction_id and d.user_id = i.winner_id) as deposit,
                       coalesce(dp.full_name, du.user_name) as decided_name,
                       (select score from identity.reputation_score s where s.user_id = i.winner_id and s.role = 'BUYER') as reputation
                from commerce.payment_incident i join auction.auction a on a.auction_id = i.auction_id
                join catalog.product p on p.product_id = a.product_id
                left join identity.users du on du.user_id = i.decided_by left join identity.profile dp on dp.user_id = i.decided_by
                order by (i.status = 'PENDING') desc, i.created_at desc""")) {
            cases.add(incident(r));
        }
        return cases;
    }

    private Map<String, Object> incident(Map<String, Object> r) {
        long winner = ((Number) r.get("winner_id")).longValue();
        OffsetDateTime closed = (OffsetDateTime) (r.get("closed_at") != null ? r.get("closed_at") : r.get("end_time"));
        List<Map<String, Object>> attempts = new ArrayList<>();
        jdbc.query("""
                select v.reference, v.amount, v.state, v.created_at from commerce.vnpay_attempt v
                where v.user_id = ? and v.created_at >= ? and v.state not in ('PENDING', 'PAID', 'SUCCESS')
                order by v.created_at""", rs -> {
            attempts.add(map("attempt_no", attempts.size() + 1, "at", rs.getObject("created_at", OffsetDateTime.class), "gateway", "VNPAY",
                    "error_code", rs.getString("state"), "amount", rs.getBigDecimal("amount"), "reason", "Giao dịch " + rs.getString("reference") + " không thành công",
                    "response_code", null, "channel", "Web"));
        }, winner, closed);
        return map("case_id", Ops.id(Ops.INCIDENT, ((Number) r.get("incident_id")).longValue()),
                "product_name", r.get("product_name"),
                "hammer_price", r.get("hammer_price"),
                "deposit", r.get("deposit"),
                "winner_alias", "Người thắng #" + winner % 10000,
                "deadline_at", (r.get("payment_clock_at") != null ? (OffsetDateTime) r.get("payment_clock_at") : closed).plusHours(paymentWindowHours),
                "status", r.get("status"),
                "attempts", attempts,
                "decided_by", r.get("decided_name"),
                "decided_at", r.get("decided_at"),
                "decision_note", r.get("decision_note"),
                "winner_tier", null,
                "reputation_score", r.get("reputation"));
    }

    /**
     * Ghi nhận kết luận lỗi cổng / không phải lỗi cổng (bắt buộc ghi chú). Chưa tự gia hạn hạn thanh toán hay huỷ tịch thu cọc:
     * hậu quả của từng kết luận còn chờ BA chốt (ghi trong STAFF_BACKEND_GAPS.md).
     */
    @Transactional
    public Map<String, Object> verifyIncident(long staffId, String caseId, String verdict, String note) {
        long id = Ops.parse(Ops.INCIDENT, caseId);
        String v = Ops.oneOf(Ops.required(verdict, "verdict"), "verdict", List.of("GATEWAY_ERROR", "NOT_GATEWAY_ERROR"));
        String why = Ops.required(note, "note");
        int updated = jdbc.update("""
                update commerce.payment_incident set status = ?, decided_by = ?, decided_at = now(), decision_note = ?
                where incident_id = ? and status = 'PENDING'""", v, staffId, why, id);
        if (updated == 0) {
            if (jdbc.queryForObject("select count(*) from commerce.payment_incident where incident_id = ?", Integer.class, id) == 0) {
                throw Ops.notFound();
            }
            throw Ops.conflict("Incident already decided");
        }
        audit.record(staffId, "PAYMENT_INCIDENT_VERIFIED", "PAYMENT_INCIDENT", Ops.id(Ops.INCIDENT, id), why, null,
                map("status", "PENDING"), map("status", v));
        return incidents().stream().filter(c -> Ops.id(Ops.INCIDENT, id).equals(c.get("case_id"))).findFirst().orElseThrow();
    }

    // ===================================================================== helpers

    private static BigDecimal sum(List<Map<String, Object>> rows, String key) {
        return rows.stream().map(r -> (BigDecimal) r.get(key)).filter(java.util.Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static LocalDate date(String value, String field) {
        String v = Ops.blankToNull(value);
        if (v == null) {
            return null;
        }
        try {
            return LocalDate.parse(v.length() > 10 ? v.substring(0, 10) : v);
        } catch (DateTimeParseException ex) {
            throw Ops.badRequest("Invalid " + field);
        }
    }

    private static Map<String, Object> clean(Map<String, Object> m) {
        Map<String, Object> copy = new LinkedHashMap<>(m);
        copy.keySet().removeIf(k -> k.startsWith("_"));
        return copy;
    }
}
