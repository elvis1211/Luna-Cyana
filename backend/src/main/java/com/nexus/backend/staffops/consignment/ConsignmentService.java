package com.nexus.backend.staffops.consignment;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Ký gửi đấu giá phía Seller (frontend services/api/consignmentApi.ts) và các hàm đọc dùng chung với Staff AUCTION.
 * Vòng đời: SUBMITTED → PROPOSED (AUCTION đề xuất) → ACCEPTED → FEE_PAID → [Premium: INBOUND_CREATED → RECEIVED / DISCREPANCY]
 * → SCHEDULED (AUCTION xếp phiên) → UNSOLD (không bán được, có thể đăng lại). Seller rút được trước khi trả phí;
 * Online đã trả phí mà chưa xếp lịch thì rút được và được hoàn 80% phí.
 */
@Service
public class ConsignmentService {

    public static final String REF_TYPE = "CONSIGNMENT";
    private static final Set<String> WITHDRAWABLE = Set.of("SUBMITTED", "PROPOSED", "REVISION_REQUESTED", "ACCEPTED");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbc;
    private final OpsTasks tasks;
    private final OpsSettings settings;
    private final ObjectMapper json = new ObjectMapper();

    /** BR-REP-02: chặn thao tác mới khi điểm uy tín ở mức Hạn chế/Khoá (null trong unit test dựng tay) */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.reputation.ReputationService reputation;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.backend.payment.service.GhnService ghn;

    /** Chỉ có tác dụng khi GHN chưa cấu hình: đơn gửi kho Premium được GHN demo lấy và giao tới kho ngay khi Seller trả phí */
    @org.springframework.beans.factory.annotation.Value("${app.shipping.ghn.demo-inbound-auto-arrive:true}")
    private boolean ghnDemoAutoArrive;

    public ConsignmentService(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, OpsTasks tasks, OpsSettings settings) {
        this.jdbc = opsJdbc.template();
        this.tasks = tasks;
        this.settings = settings;
    }

    // ------------------------------------------------------------------ Seller

    /** POST /seller/consignments: chỉ sản phẩm APPROVED trong Kho Ký Gửi của chính seller (BR-INV-06), không duyệt lại */
    @Transactional
    public Map<String, Object> create(long sellerId, String productId, String serviceType, BigDecimal desiredReserve) {
        if (reputation != null) {
            reputation.requireNotRestricted(sellerId, com.nexus.backend.reputation.ReputationRole.SELLER, "submit new consignments");
        }
        long pid = Ops.parse(PublicId.PRODUCT, Ops.required(productId, "product_id"));
        String type = Ops.oneOf(Ops.required(serviceType, "service_type"), "service_type", List.of("ONLINE", "PREMIUM"));
        // Giá sàn mong muốn bắt buộc khi gửi yêu cầu ký gửi: sản phẩm Kho Ký Gửi không còn nhập giá lúc thêm vào kho
        if (desiredReserve == null) {
            throw Ops.badRequest("desired_reserve is required");
        }
        if (desiredReserve.signum() <= 0) {
            throw Ops.badRequest("desired_reserve must be positive");
        }
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select p.review_status, p.sales_channel, p.status,
                       exists(select 1 from auction.auction a where a.product_id = p.product_id
                              and a.status in ('PENDING_REVIEW', 'SCHEDULED', 'ACTIVE')) as live_auction
                from catalog.product p
                where p.product_id = ? and exists (select 1 from catalog.inventory i where i.product_id = p.product_id and i.user_id = ?)
                for update of p""", pid, sellerId);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> p = rows.get(0);
        if (!"APPROVED".equals(p.get("review_status")) || !"CONSIGNMENT".equals(p.get("sales_channel"))
                || !"ACTIVE".equals(p.get("status"))) {
            throw Ops.conflict("Only approved products in the consignment inventory can be consigned");
        }
        if (Boolean.TRUE.equals(p.get("live_auction"))) {
            throw Ops.conflict("Product already has an auction in progress");
        }
        long id;
        try {
            // Bản sửa nội dung đang chờ REVIEW: duyệt sau khi đã định giá / lên lịch sẽ đổi nội dung lô mà Auction không thẩm định lại
            if (jdbc.queryForObject("select count(*) from catalog.product_revision where product_id = ? and status = 'PENDING_REVIEW'",
                    Long.class, pid) > 0) {
                throw Ops.conflict("Product has a revision waiting for review; wait for the review result before consigning");
            }
            id = jdbc.queryForObject("""
                    insert into ops.consignment (product_id, seller_id, service_type, status, desired_reserve)
                    values (?, ?, ?, 'SUBMITTED', ?) returning consignment_id""", Long.class, pid, sellerId, type, desiredReserve);
        } catch (DuplicateKeyException ex) {
            throw Ops.conflict("Product already has a consignment in progress");
        }
        tasks.open(TaskTypes.CONSIGNMENT_REQUEST, REF_TYPE, id, settings.slaConsignment);
        return detail(id);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listForSeller(long sellerId) {
        List<Map<String, Object>> data = new ArrayList<>();
        for (Long id : jdbc.queryForList("select consignment_id from ops.consignment where seller_id = ? order by created_at desc, consignment_id desc",
                Long.class, sellerId)) {
            data.add(summary(row(id)));
        }
        return map("data", data);
    }

    /** Seller chỉ xem hồ sơ của mình; Staff AUCTION / OPERATIONS / Admin xem mọi hồ sơ */
    @Transactional(readOnly = true)
    public Map<String, Object> detailFor(long viewerId, boolean staffView, String consignmentId) {
        long id = Ops.parse(Ops.CONSIGNMENT, consignmentId);
        Map<String, Object> row = row(id);
        if (!staffView && ((Number) row.get("seller_id")).longValue() != viewerId) {
            throw Ops.notFound();
        }
        return detail(id);
    }

    /**
     * Seller đồng ý báo giá. Báo giá điều chỉnh sau khi kiểm tra hàng Premium (phí đã trả, mục 5.6 hướng 1): không trả phí lại,
     * hồ sơ về VERIFIED để xếp lịch; tier thấp hơn thì hoàn phần chênh lệch vào ví, tier cao hơn không thu thêm.
     */
    @Transactional
    public Map<String, Object> accept(long sellerId, String consignmentId, String proposalId) {
        long id = lockOwned(sellerId, consignmentId);
        long pid = Ops.parse(Ops.PROPOSAL, proposalId);
        requireStatus(id, Set.of("PROPOSED"));
        Boolean feePaid = jdbc.query("select fee_already_paid from ops.consignment_proposal where proposal_id = ? and consignment_id = ? and status = 'ACTIVE'",
                (rs, i) -> rs.getBoolean(1), pid, id).stream().findFirst().orElse(null);
        if (feePaid == null) {
            throw Ops.conflict("Proposal is no longer active");
        }
        jdbc.update("update ops.consignment_proposal set status = 'SUPERSEDED' where consignment_id = ? and status = 'ACCEPTED'", id);
        jdbc.update("update ops.consignment_proposal set status = 'ACCEPTED' where proposal_id = ?", pid);
        if (!feePaid) {
            setStatus(id, "ACCEPTED");
            return detail(id);
        }
        BigDecimal paid = feePaidAmount(id);
        BigDecimal newFee = jdbc.queryForObject("select service_fee from ops.consignment_proposal where proposal_id = ?", BigDecimal.class, pid);
        BigDecimal diff = paid.subtract(newFee);
        if (diff.signum() > 0) {
            creditWallet(sellerId, diff, "CONSIGNMENT_FEE_REFUND");
            jdbc.update("update ops.consignment set fee_paid_amount = ? where consignment_id = ?", newFee, id);
        }
        setStatus(id, "VERIFIED");
        return detail(id);
    }

    /** Yêu cầu xem lại Reserve: hồ sơ quay lại hàng đợi AUCTION, không phát sinh phí */
    @Transactional
    public Map<String, Object> requestRevision(long sellerId, String consignmentId, String proposalId, String reason) {
        long id = lockOwned(sellerId, consignmentId);
        long pid = Ops.parse(Ops.PROPOSAL, proposalId);
        String why = Ops.required(reason, "reason");
        requireStatus(id, Set.of("PROPOSED"));
        if (jdbc.queryForObject("select count(*) from ops.consignment_proposal where proposal_id = ? and consignment_id = ? and status = 'ACTIVE'",
                Integer.class, pid, id) == 0) {
            throw Ops.conflict("Proposal is no longer active");
        }
        jdbc.update("update ops.consignment set status = 'REVISION_REQUESTED', revision_reason = ?, updated_at = now() where consignment_id = ?", why, id);
        tasks.open(TaskTypes.CONSIGNMENT_REQUEST, REF_TYPE, id, settings.slaConsignment);
        return detail(id);
    }

    /**
     * Rút yêu cầu (đặc tả v0.8 mục 5.5, BR-CON-02 và quyết định 22/11/2026):
     * <ul>
     *   <li>Chưa trả phí: không mất phí.</li>
     *   <li>Online đã trả phí, chưa xếp lịch: giữ 20%, hoàn 80%.</li>
     *   <li>Premium đã trả phí, hàng chưa tới kho: hoàn 100%, huỷ đơn gửi kho.</li>
     *   <li>Premium hàng đã tới kho, chưa xếp lịch: giữ 20% phí kiểm định, hoàn 80%, trả hàng cho Seller (Seller chịu ship).</li>
     *   <li>Đã xếp lịch: không tự rút, đi luồng huỷ phiên (mục 6.8).</li>
     * </ul>
     */
    @Transactional
    public Map<String, Object> withdraw(long sellerId, String consignmentId) {
        long id = lockOwned(sellerId, consignmentId);
        Map<String, Object> r = row(id);
        WithdrawCase w = withdrawCase(r);
        if (w == null) {
            requireStatus(id, WITHDRAWABLE);
        }
        jdbc.update("update ops.consignment_proposal set status = 'SUPERSEDED' where consignment_id = ? and status = 'ACTIVE'", id);
        if (w != null) {
            refundFee(sellerId, id, w.retainRate());
            if (w.returnGoods()) {
                openReturn(id, "WITHDRAWN");
            }
            if (w.cancelInbound()) {
                jdbc.update("update ops.inbound_order set status = 'CANCELLED' where consignment_id = ? and status in ('IN_TRANSIT', 'ARRIVED')", id);
            }
        }
        setStatus(id, "WITHDRAWN");
        tasks.cancelActive(REF_TYPE, id, "WITHDRAWN");
        jdbc.update("""
                update ops.staff_task set status = 'CANCELLED', closed_at = now(), result = 'WITHDRAWN', assignee_id = null, lease_expires_at = null
                where ref_type = 'INBOUND' and status in ('OPEN', 'IN_PROGRESS')
                  and ref_id in (select inbound_id from ops.inbound_order where consignment_id = ?)""", id);
        return detail(id);
    }

    /** AUCTION chọn hướng "Rút" sau kiểm tra hàng (mục 5.6 hướng 2): như dòng 2 bảng 5.5, giữ 20%, hoàn 80%, trả hàng */
    void withdrawAfterCheck(long id) {
        long seller = ((Number) row(id).get("seller_id")).longValue();
        jdbc.update("update ops.consignment_proposal set status = 'SUPERSEDED' where consignment_id = ? and status = 'ACTIVE'", id);
        refundFee(seller, id, settings.premiumInspectionRetainRate);
        openReturn(id, "WITHDRAWN");
        setStatus(id, "WITHDRAWN");
        tasks.cancelActive(REF_TYPE, id, "WITHDRAWN");
    }

    /** AUCTION chọn hướng "Từ chối" (mục 5.6 hướng 3): không hoàn phí, trả hàng (Seller chịu ship); trừ điểm do người gọi làm */
    void rejectAfterCheck(long id, String reason) {
        jdbc.update("update ops.consignment_proposal set status = 'SUPERSEDED' where consignment_id = ? and status = 'ACTIVE'", id);
        jdbc.update("update ops.consignment set status = 'REJECTED', reject_reason = ?, updated_at = now() where consignment_id = ?", reason, id);
        openReturn(id, "REJECTED");
        tasks.cancelActive(REF_TYPE, id, "REJECTED");
    }

    /** Cách xử lý phí khi rút sau khi đã trả phí; null = chưa trả phí (hoặc trạng thái không cho rút) */
    record WithdrawCase(BigDecimal retainRate, boolean returnGoods, boolean cancelInbound) {
    }

    /** GHN đã giao kiện tới kho (chưa nhận) — theo bảng 5.5 tính là "hàng đã tới kho" */
    private boolean inboundArrived(Map<String, Object> r) {
        Object cid = r.get("consignment_id");
        return cid != null && jdbc.queryForObject(
                "select count(*) from ops.inbound_order where consignment_id = ? and status = 'ARRIVED'", Integer.class, ((Number) cid).longValue()) > 0;
    }

    WithdrawCase withdrawCase(Map<String, Object> r) {
        String status = (String) r.get("status");
        boolean premium = "PREMIUM".equals(r.get("service_type"));
        if (!premium && "FEE_PAID".equals(status)) {
            return new WithdrawCase(settings.onlineWithdrawRetainRate, false, false);
        }
        if (premium && "INBOUND_CREATED".equals(status) && inboundArrived(r)) {
            return new WithdrawCase(settings.premiumInspectionRetainRate, true, true);
        }
        if (premium && Set.of("FEE_PAID", "INBOUND_CREATED").contains(status)) {
            return new WithdrawCase(BigDecimal.ZERO, false, true);
        }
        if (premium && Set.of("RECEIVED", "DISCREPANCY", "VERIFIED").contains(status)) {
            return new WithdrawCase(settings.premiumInspectionRetainRate, true, false);
        }
        // Báo giá điều chỉnh sau kiểm tra hàng Premium (ADJUST, mục 5.6): phí đã trả, hàng đã ở kho. Rút lúc này (kể cả sau khi
        // xin xem lại) như hàng đã tới kho: giữ 20% phí kiểm định, hoàn 80%, trả hàng. Trước đây rơi vào nhánh "chưa trả phí".
        if (premium && r.get("fee_paid_at") != null && Set.of("PROPOSED", "REVISION_REQUESTED").contains(status)) {
            return new WithdrawCase(settings.premiumInspectionRetainRate, true, false);
        }
        return null;
    }

    /**
     * Trả phí dịch vụ. Phí lấy từ đề xuất đã đồng ý; phí 0 (chưa chốt biểu phí) thì ghi nhận ngay.
     * Phí > 0 trừ ví Nexus và ghi sổ CONSIGNMENT_FEE (cổng VNPAY cho ký gửi chưa có). Premium sinh đơn gửi kho + task OPERATIONS.
     * Gọi lặp (cùng hoặc khác Idempotency-Key) sau khi đã trả chỉ trả về hồ sơ, không trừ tiền lần nữa.
     */
    @Transactional
    public Map<String, Object> payFee(long sellerId, String consignmentId) {
        long id = lockOwned(sellerId, consignmentId);
        String status = status(id);
        if (!"ACCEPTED".equals(status)) {
            if (row(id).get("fee_paid_at") != null) {
                return map("payment_url", null, "consignment", detail(id));
            }
            throw Ops.conflict("Consignment is not waiting for the service fee");
        }
        BigDecimal fee = jdbc.queryForObject("""
                select service_fee from ops.consignment_proposal where consignment_id = ? and status = 'ACCEPTED'
                order by version desc limit 1""", BigDecimal.class, id);
        if (fee != null && fee.signum() > 0) {
            Long wallet = jdbc.query("select wallet_id from commerce.wallet where user_id = ? for update",
                    (rs, i) -> rs.getLong(1), sellerId).stream().findFirst().orElse(null);
            int debited = wallet == null ? 0
                    : jdbc.update("update commerce.wallet set balance = balance - ? where wallet_id = ? and balance >= ?", fee, wallet, fee);
            if (debited == 0) {
                throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Insufficient wallet balance for the service fee");
            }
            jdbc.update("insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status) values (?, 'CONSIGNMENT_FEE', ?, 'SUCCESS')",
                    wallet, fee);
        }
        jdbc.update("update ops.consignment set status = 'FEE_PAID', fee_paid_at = now(), fee_paid_amount = ?, updated_at = now() where consignment_id = ?",
                fee == null ? BigDecimal.ZERO : fee, id);
        if ("PREMIUM".equals(row(id).get("service_type"))) {
            Long warehouse = jdbc.queryForObject("""
                    select coalesce((select i.warehouse_id from catalog.inventory i join ops.consignment c on c.product_id = i.product_id
                                     where c.consignment_id = ? order by i.inventory_id limit 1),
                                    (select min(warehouse_id) from catalog.warehouse))""", Long.class, id);
            // GHN chưa cấu hình (MVP chạy GHN demo): ghi nhận luôn GHN đã lấy hàng và giao tới kho để Operations nhận được ngay
            boolean demoArrive = ghnDemoAutoArrive && (ghn == null || !ghn.enabled());
            long inbound = jdbc.queryForObject("""
                    insert into ops.inbound_order (consignment_id, warehouse_id, status, seal_code, tracking_code, picked_up_at, arrived_at)
                    values (?, ?, ?, ?, ?, ?, ?) returning inbound_id""", Long.class,
                    id, warehouse, demoArrive ? "ARRIVED" : "IN_TRANSIT", "SL-" + token(4),
                    (demoArrive ? "GHNDEMO-IN-" : "NX") + token(5), demoArrive ? Ops.now() : null, demoArrive ? Ops.now() : null);
            setStatus(id, "INBOUND_CREATED");
            tasks.open(TaskTypes.INBOUND_RECEIVE, "INBOUND", inbound, settings.slaInbound);
        }
        return map("payment_url", null, "consignment", detail(id));
    }

    /**
     * Seller có rút được không và rút thì mất bao nhiêu phí, để giao diện hiện đúng quy định mà không ghi cứng tỷ lệ.
     * retain_rate/retained_amount/refund_amount chỉ có khi rút sau khi đã trả phí.
     */
    private Map<String, Object> withdrawPolicy(long id, Map<String, Object> r) {
        WithdrawCase w = withdrawCase(r);
        if (w == null) {
            return map("allowed", WITHDRAWABLE.contains((String) r.get("status")), "after_fee_paid", false,
                    "retain_rate", settings.onlineWithdrawRetainRate, "retained_amount", null, "refund_amount", null, "return_goods", false);
        }
        BigDecimal fee = feePaidAmount(id);
        BigDecimal retained = retainedPart(fee, w.retainRate());
        return map("allowed", true, "after_fee_paid", true, "retain_rate", w.retainRate(),
                "retained_amount", retained, "refund_amount", fee.subtract(retained), "return_goods", w.returnGoods());
    }

    /** Quyền lợi sau UNSOLD / Winner bùng (BR-CON-03, BR-FEE-05): lần đầu tái đấu giá miễn phí hoặc hoàn phí; sau đó tính phí */
    private Map<String, Object> relistPolicy(long id, Map<String, Object> r) {
        if (!Set.of("UNSOLD", "NOT_COMPLETED").contains(r.get("status"))) {
            return null;
        }
        boolean used = Boolean.TRUE.equals(r.get("relist_benefit_used"));
        boolean premium = "PREMIUM".equals(r.get("service_type"));
        BigDecimal fee = feePaidAmount(id);
        BigDecimal refund = used ? BigDecimal.ZERO
                : fee.subtract(premium ? retainedPart(fee, settings.premiumInspectionRetainRate) : BigDecimal.ZERO);
        return map("free_relist", !used, "relist_fee", used ? acceptedFee(id) : BigDecimal.ZERO,
                "decline_refund", refund, "decline_returns_goods", premium, "awaiting_decision", r.get("relist_request") == null);
    }

    private BigDecimal acceptedFee(long id) {
        return jdbc.query("""
                select service_fee from ops.consignment_proposal where consignment_id = ? and status = 'ACCEPTED'
                order by version desc limit 1""", (rs, i) -> rs.getBigDecimal(1), id).stream().findFirst().orElse(BigDecimal.ZERO);
    }

    /** Phí thực đã trả (hồ sơ cũ chưa có cột này thì lấy phí của báo giá đã đồng ý) */
    private BigDecimal feePaidAmount(long id) {
        BigDecimal paid = jdbc.queryForObject("select fee_paid_amount from ops.consignment where consignment_id = ?", BigDecimal.class, id);
        return paid != null ? paid : acceptedFee(id);
    }

    private static BigDecimal retainedPart(BigDecimal fee, BigDecimal rate) {
        return fee.multiply(rate).setScale(0, RoundingMode.HALF_UP).min(fee);
    }

    /** Hoàn phí: giữ retainRate, phần còn lại cộng vào ví Seller và ghi sổ */
    private void refundFee(long sellerId, long id, BigDecimal retainRate) {
        BigDecimal fee = feePaidAmount(id);
        BigDecimal retained = retainedPart(fee, retainRate);
        BigDecimal refund = fee.subtract(retained);
        creditWallet(sellerId, refund, "CONSIGNMENT_FEE_REFUND");
        jdbc.update("""
                update ops.consignment set fee_refund_amount = ?, fee_retained_amount = ?, fee_refunded_at = now(), updated_at = now()
                where consignment_id = ?""", refund, retained, id);
    }

    private void creditWallet(long userId, BigDecimal amount, String type) {
        if (amount == null || amount.signum() <= 0) {
            return;
        }
        Long wallet = jdbc.query("select wallet_id from commerce.wallet where user_id = ? for update",
                (rs, i) -> rs.getLong(1), userId).stream().findFirst().orElse(null);
        if (wallet == null) {
            wallet = jdbc.queryForObject("insert into commerce.wallet (user_id, balance) values (?, 0) returning wallet_id", Long.class, userId);
        }
        jdbc.update("update commerce.wallet set balance = balance + ? where wallet_id = ?", amount, wallet);
        jdbc.update("insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status) values (?, ?, ?, 'SUCCESS')",
                wallet, type, amount);
    }

    private void debitWallet(long userId, BigDecimal amount, String type) {
        if (amount == null || amount.signum() <= 0) {
            return;
        }
        Long wallet = jdbc.query("select wallet_id from commerce.wallet where user_id = ? for update",
                (rs, i) -> rs.getLong(1), userId).stream().findFirst().orElse(null);
        int debited = wallet == null ? 0
                : jdbc.update("update commerce.wallet set balance = balance - ? where wallet_id = ? and balance >= ?", amount, wallet, amount);
        if (debited == 0) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Insufficient wallet balance for the service fee");
        }
        jdbc.update("insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status) values (?, ?, ?, 'SUCCESS')",
                wallet, type, amount);
    }

    /** Mở phiếu trả hàng Premium về Seller (Seller chịu ship) và task OPERATIONS; gọi lặp không tạo trùng */
    void openReturn(long id, String reason) {
        Long returnId = jdbc.query("""
                insert into ops.consignment_return (consignment_id, reason) values (?, ?)
                on conflict (consignment_id) do nothing returning return_id""", (rs, i) -> rs.getLong(1), id, reason)
                .stream().findFirst().orElse(null);
        if (returnId != null) {
            tasks.open(TaskTypes.CONSIGNMENT_RETURN, "CONSIGNMENT_RETURN", returnId, settings.slaOutbound);
        }
    }

    /**
     * Tái đấu giá sau UNSOLD hoặc Winner bùng (BR-CON-03): lần đầu miễn phí ký gửi (dùng quyền lợi một lần); từ lần sau
     * phí tính như bình thường (trừ ví). Hồ sơ quay lại hàng đợi AUCTION để xếp phiên; Auction lập lịch, không tự động.
     */
    @Transactional
    public Map<String, Object> relist(long sellerId, String consignmentId, Map<String, Object> input) {
        long id = lockOwned(sellerId, consignmentId);
        requireStatus(id, Set.of("UNSOLD", "NOT_COMPLETED"));
        Map<String, Object> r = row(id);
        if (r.get("relist_request") != null) {
            throw Ops.conflict("A relist request is already waiting to be scheduled");
        }
        String reserveOption = Ops.oneOf(str(input, "reserve_option", "KEEP"), "reserve_option", List.of("KEEP", "RECOMMENDED", "CUSTOM"));
        Object customReserve = input == null ? null : input.get("reserve_price");
        if ("CUSTOM".equals(reserveOption)) {
            // AUC-02: giá phải là số dương; đầu vào sai trả 400 thay vì 500
            BigDecimal reserve;
            try {
                reserve = customReserve == null ? null : new BigDecimal(customReserve.toString().trim());
            } catch (NumberFormatException ex) {
                throw Ops.badRequest("reserve_price must be a number");
            }
            if (reserve == null || reserve.signum() <= 0 || reserve.stripTrailingZeros().scale() > 0) {
                throw Ops.badRequest("reserve_price must be a positive whole VND amount");
            }
            // Giá Mua ngay là tuỳ chọn (có thể null): không dùng Stream.findFirst trên phần tử null (gây NPE)
            List<BigDecimal> buyNows = jdbc.query("""
                    select buy_now_price from ops.consignment_proposal where consignment_id = ? and status = 'ACCEPTED'
                    order by version desc limit 1""", (rs, i) -> rs.getBigDecimal(1), id);
            BigDecimal buyNow = buyNows.isEmpty() ? null : buyNows.get(0);
            if (buyNow != null && reserve.compareTo(buyNow) >= 0) {
                throw Ops.badRequest("reserve_price must stay below the buy now price");
            }
            customReserve = reserve;
        }
        boolean free = !Boolean.TRUE.equals(r.get("relist_benefit_used"));
        BigDecimal fee = free ? BigDecimal.ZERO : acceptedFee(id);
        debitWallet(sellerId, fee, "CONSIGNMENT_FEE");
        Map<String, Object> request = map(
                "reserve_option", reserveOption,
                "reserve_price", customReserve,
                "schedule_preference", Ops.oneOf(str(input, "schedule_preference", "NEXT_FIT"), "schedule_preference",
                        List.of("NEXT_FIT", "WEEKEND_EVENING", "THEMED")),
                "note", input == null ? null : input.get("note"),
                "free_relist", free,
                "relist_fee", fee,
                "submitted_at", Ops.now());
        jdbc.update("""
                update ops.consignment set relist_request = ?::jsonb, relist_benefit_used = true, relist_count = relist_count + 1,
                       updated_at = now() where consignment_id = ?""", json.writeValueAsString(request), id);
        closeInquiry(id, "RELIST");
        tasks.open(TaskTypes.CONSIGNMENT_REQUEST, REF_TYPE, id, settings.slaConsignment);
        return detail(id);
    }

    /**
     * A09 (quyết định 28/11/2026): Seller rút yêu cầu tái đấu giá khi Auction chưa lên lịch. Quyền miễn phí chỉ tính khi yêu cầu
     * còn giữ: rút thì trả lại quyền (lần miễn phí) hoặc hoàn phí đã trừ (lần tính phí). Hồ sơ về chờ Seller quyết định lại.
     * Đã lên lịch thì hồ sơ không còn UNSOLD/NOT_COMPLETED nên không rút được (xuất bản phiên khoá cùng dòng hồ sơ).
     */
    @Transactional
    public Map<String, Object> withdrawRelist(long sellerId, String consignmentId) {
        long id = lockOwned(sellerId, consignmentId);
        requireStatus(id, Set.of("UNSOLD", "NOT_COMPLETED"));
        Map<String, Object> r = row(id);
        Object raw = r.get("relist_request");
        if (raw == null) {
            throw Ops.conflict("Không có yêu cầu đấu giá lại nào đang chờ xếp lịch");
        }
        Map<?, ?> request = json.readValue(raw.toString(), Map.class);
        boolean wasFree = Boolean.TRUE.equals(request.get("free_relist"));
        BigDecimal fee = request.get("relist_fee") == null ? BigDecimal.ZERO : new BigDecimal(request.get("relist_fee").toString());
        if (!wasFree) {
            creditWallet(sellerId, fee, "CONSIGNMENT_FEE_REFUND");
        }
        jdbc.update("""
                update ops.consignment set relist_request = null, relist_count = greatest(relist_count - 1, 0),
                       relist_benefit_used = case when ? then false else relist_benefit_used end, updated_at = now()
                where consignment_id = ?""", wasFree, id);
        // Bỏ task xếp lịch của yêu cầu vừa rút; mở lại việc hỏi Seller có tái đấu giá hay không
        jdbc.update("""
                update ops.staff_task set status = 'CANCELLED', closed_at = now(), result = 'RELIST_WITHDRAWN', lease_expires_at = null
                where task_type = ? and ref_type = ? and ref_id = ? and status in ('OPEN', 'IN_PROGRESS')""",
                TaskTypes.CONSIGNMENT_REQUEST, REF_TYPE, id);
        tasks.open(TaskTypes.RELIST_INQUIRY, REF_TYPE, id, settings.slaConsignment);
        return detail(id);
    }

    /**
     * Seller không tái đấu giá sau UNSOLD / Winner bùng (BR-FEE-05): đóng hồ sơ; nếu chưa dùng quyền lợi một lần thì hoàn phí
     * (Online 100%; Premium giữ 20% phí kiểm định vì hàng đã được Operations nhận). Premium trả hàng về Seller, Seller chịu ship.
     */
    @Transactional
    public Map<String, Object> declineRelist(long sellerId, String consignmentId) {
        long id = lockOwned(sellerId, consignmentId);
        requireStatus(id, Set.of("UNSOLD", "NOT_COMPLETED"));
        Map<String, Object> r = row(id);
        if (r.get("relist_request") != null) {
            throw Ops.conflict("A relist request is already waiting to be scheduled");
        }
        boolean premium = "PREMIUM".equals(r.get("service_type"));
        if (!Boolean.TRUE.equals(r.get("relist_benefit_used"))) {
            refundFee(sellerId, id, premium ? settings.premiumInspectionRetainRate : BigDecimal.ZERO);
            jdbc.update("update ops.consignment set relist_benefit_used = true where consignment_id = ?", id);
        }
        if (premium) {
            openReturn(id, "CLOSED");
        }
        setStatus(id, "CLOSED");
        closeInquiry(id, "CLOSED");
        return detail(id);
    }

    private void closeInquiry(long id, String result) {
        jdbc.update("""
                update ops.staff_task set status = 'DONE', closed_at = now(), result = ?, lease_expires_at = null
                where task_type = 'RELIST_INQUIRY' and ref_id = ? and status in ('OPEN', 'IN_PROGRESS')""", result, id);
    }

    /**
     * Seller ghi ý kiến về biên bản sai khác nhập kho. v0.8 mục 5.6: Operations chỉ ghi dữ kiện, AUCTION quyết định hướng xử lý,
     * nên ý kiến của Seller chỉ được lưu để Auction tham khảo, không đổi trạng thái hồ sơ.
     */
    @Transactional
    public Map<String, Object> respondDiscrepancy(long sellerId, String consignmentId, String decision, String note) {
        long id = lockOwned(sellerId, consignmentId);
        String d = Ops.oneOf(Ops.required(decision, "decision"), "decision", List.of("ACCEPT", "DISPUTE"));
        requireStatus(id, Set.of("DISCREPANCY"));
        int updated = jdbc.update("""
                update ops.inbound_order set seller_response = ?, response_note = ?, responded_at = now()
                where consignment_id = ? and seller_response is null""", d, Ops.blankToNull(note), id);
        if (updated == 0) {
            throw Ops.conflict("Discrepancy already answered");
        }
        return detail(id);
    }

    // ------------------------------------------------------------------ đọc dùng chung

    private Map<String, Object> returnShipment(long id) {
        return jdbc.queryForList("select * from ops.consignment_return where consignment_id = ?", id).stream().findFirst()
                .map(x -> map("return_id", Ops.id("CRT", ((Number) x.get("return_id")).longValue()), "reason", x.get("reason"),
                        "status", x.get("status"), "shipping_paid_by", x.get("shipping_paid_by"),
                        "tracking_code", x.get("tracking_code"), "created_at", x.get("created_at"), "handed_over_at", x.get("handed_over_at"),
                        "delivered_at", x.get("delivered_at"), "received_at", x.get("received_at")))
                .orElse(null);
    }

    /**
     * Trang theo dõi trả hàng ký gửi của Seller: trạng thái đơn trả, mã vận đơn, kho gửi đi và địa chỉ nhận (địa chỉ mặc định
     * của Seller). Chỉ chủ hồ sơ xem được.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> returnDetail(long sellerId, String consignmentId) {
        long id = Ops.parse(Ops.CONSIGNMENT, consignmentId);
        Map<String, Object> r = row(id);
        if (((Number) r.get("seller_id")).longValue() != sellerId) {
            throw Ops.notFound();
        }
        Map<String, Object> shipment = returnShipment(id);
        if (shipment == null) {
            throw Ops.notFound();
        }
        String warehouse = jdbc.queryForList(
                "select w.warehouse_name from ops.inbound_order o join catalog.warehouse w on w.warehouse_id = o.warehouse_id where o.consignment_id = ?",
                String.class, id).stream().findFirst()
                .orElseGet(() -> jdbc.queryForList("select warehouse_name from catalog.warehouse order by warehouse_id limit 1", String.class)
                        .stream().findFirst().orElse(null));
        Map<String, Object> address = jdbc.queryForList(
                "select receiver_name, receiver_phone, street_detail, ward, district, province from identity.user_address "
                        + "where user_id = ? and status = 'ACTIVE' order by is_default desc, address_id limit 1", sellerId).stream().findFirst()
                .map(a -> map("receiver_name", a.get("receiver_name"), "receiver_phone", a.get("receiver_phone"),
                        "line", String.join(", ", java.util.stream.Stream.of("street_detail", "ward", "district", "province")
                                .map(k -> (String) a.get(k)).filter(v -> v != null && !v.isBlank()).toList())))
                .orElse(null);
        shipment.put("consignment_id", Ops.id(Ops.CONSIGNMENT, id));
        shipment.put("product_name", r.get("product_name"));
        shipment.put("cover_url", r.get("cover_url"));
        shipment.put("service_type", r.get("service_type"));
        shipment.put("carrier", "GHN");
        shipment.put("from_warehouse", warehouse);
        shipment.put("to_address", address);
        return shipment;
    }

    /** Seller xác nhận đã nhận lại hàng: đóng đơn trả (được khi hàng đã giao GHN hoặc GHN báo đã giao) */
    @Transactional
    public Map<String, Object> confirmReturnReceived(long sellerId, String consignmentId) {
        long id = lockOwned(sellerId, consignmentId);
        int updated = jdbc.update(
                "update ops.consignment_return set status = 'RECEIVED', received_at = now(), delivered_at = coalesce(delivered_at, now()) "
                        + "where consignment_id = ? and status in ('HANDED_OVER', 'DELIVERED')", id);
        if (updated == 0) {
            throw Ops.conflict("Return is not on its way to the seller");
        }
        return returnDetail(sellerId, consignmentId);
    }

    public Map<String, Object> row(long id) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select c.*, p.product_name, p.price as product_price, cat.category_name,
                       coalesce(pr.full_name, u.user_name) as seller_name,
                       (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                        order by i.is_primary desc, i.display_order, i.image_id limit 1) as cover_url
                from ops.consignment c
                join catalog.product p on p.product_id = c.product_id
                join catalog.category cat on cat.category_id = p.category_id
                join identity.users u on u.user_id = c.seller_id
                left join identity.profile pr on pr.user_id = c.seller_id
                where c.consignment_id = ?""", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        return rows.get(0);
    }

    public Map<String, Object> summary(Map<String, Object> r) {
        return map(
                "consignment_id", Ops.id(Ops.CONSIGNMENT, ((Number) r.get("consignment_id")).longValue()),
                "product_id", PublicId.format(PublicId.PRODUCT, ((Number) r.get("product_id")).longValue()),
                "product_name", r.get("product_name"),
                "cover_url", r.get("cover_url"),
                "service_type", r.get("service_type"),
                "status", r.get("status"),
                "created_at", r.get("created_at"),
                "updated_at", r.get("updated_at"));
    }

    public Map<String, Object> detail(long id) {
        Map<String, Object> r = row(id);
        Map<String, Object> d = summary(r);
        d.put("desired_reserve", r.get("desired_reserve"));
        d.put("proposals", proposals(id));
        d.put("revision_reason", r.get("revision_reason"));
        d.put("reject_reason", r.get("reject_reason"));
        d.put("fee_paid_at", r.get("fee_paid_at"));
        d.put("fee_refund_amount", r.get("fee_refund_amount"));
        d.put("fee_retained_amount", r.get("fee_retained_amount"));
        d.put("fee_refunded_at", r.get("fee_refunded_at"));
        d.put("withdraw_policy", withdrawPolicy(id, r));
        d.put("relist_policy", relistPolicy(id, r));
        d.put("relist_count", r.get("relist_count"));
        d.put("premium_check", r.get("premium_checked_at") == null ? null : map("decision", r.get("premium_check_decision"),
                "note", r.get("premium_check_note"), "at", r.get("premium_checked_at")));
        d.put("return_shipment", returnShipment(id));
        d.put("inbound", inbound(id));
        Long auctionId = r.get("auction_id") == null ? null : ((Number) r.get("auction_id")).longValue();
        d.put("auction_id", auctionId == null ? null : PublicId.format(PublicId.AUCTION, auctionId));
        d.put("auction_start_at", auctionId == null ? null
                : jdbc.queryForObject("select start_time from auction.auction where auction_id = ?", OffsetDateTime.class, auctionId));
        d.put("last_auction", "UNSOLD".equals(r.get("status")) && auctionId != null ? lastAuction(auctionId) : null);
        d.put("relist_request", r.get("relist_request") == null ? null : json.readValue(r.get("relist_request").toString(), Map.class));
        return d;
    }

    public List<Map<String, Object>> proposals(long id) {
        return jdbc.query("""
                select * from ops.consignment_proposal where consignment_id = ? order by version desc""", (rs, i) -> map(
                "proposal_id", Ops.id(Ops.PROPOSAL, rs.getLong("proposal_id")),
                "version", rs.getInt("version"),
                "market_value_tier", rs.getString("market_value_tier"),
                "assessed_market_value", rs.getBigDecimal("assessed_market_value"),
                "starting_price", rs.getBigDecimal("starting_price"),
                "reserve_price", rs.getBigDecimal("reserve_price"),
                "buy_now_price", rs.getBigDecimal("buy_now_price"),
                "service_fee", rs.getBigDecimal("service_fee"),
                "note", rs.getString("note"),
                "created_at", rs.getObject("created_at", OffsetDateTime.class),
                "status", rs.getString("status"),
                "commission_rate", rs.getBigDecimal("commission_rate"),
                "respond_by", rs.getObject("respond_by", OffsetDateTime.class)), id);
    }

    private Map<String, Object> inbound(long consignmentId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select o.*, w.warehouse_name, w.warehouse_address, coalesce(ins.full_name, iu.user_name) as inspector
                from ops.inbound_order o
                left join catalog.warehouse w on w.warehouse_id = o.warehouse_id
                left join identity.users iu on iu.user_id = o.issue_reported_by
                left join identity.profile ins on ins.user_id = o.issue_reported_by
                where o.consignment_id = ?""", consignmentId);
        if (rows.isEmpty()) {
            return null;
        }
        Map<String, Object> o = rows.get(0);
        String status = (String) o.get("status");
        List<Map<String, Object>> events = new ArrayList<>();
        if (o.get("issue_reported_at") != null) {
            events.add(map("at", o.get("issue_reported_at"), "title", "Kho báo sai lệch khi mở niêm phong",
                    "detail", o.get("issue_reason"), "tone", "bad"));
        }
        if (o.get("arrived_at") != null && o.get("received_at") == null) {
            events.add(map("at", o.get("arrived_at"), "title", "GHN đã giao kiện tới kho",
                    "detail", "Chờ kho mở kiện, chụp ảnh và kiểm tra", "tone", "ok"));
        }
        if (o.get("picked_up_at") != null) {
            events.add(map("at", o.get("picked_up_at"), "title", "GHN đã lấy hàng", "detail", "Mã vận đơn " + o.get("tracking_code"), "tone", "info"));
        }
        if (o.get("received_at") != null) {
            events.add(map("at", o.get("received_at"), "title", "Kho đã nhận và nhập kiện",
                    "detail", o.get("receive_note") == null ? "" : o.get("receive_note"), "tone", "ok"));
        }
        events.add(map("at", o.get("created_at"), "title", "Đã tạo đơn gửi kho",
                "detail", "Mã vận đơn " + o.get("tracking_code"), "tone", "info"));
        Map<String, Object> discrepancy = null;
        if (o.get("issue_reported_at") != null) {
            discrepancy = map("reported_at", o.get("issue_reported_at"), "inspector", o.get("inspector"),
                    "photos", photoUrls(o.get("photos")), "seller_response", o.get("seller_response"),
                    "response_note", o.get("response_note"), "responded_at", o.get("responded_at"));
        }
        return map(
                "inbound_id", Ops.id(Ops.INBOUND, ((Number) o.get("inbound_id")).longValue()),
                "tracking_code", o.get("tracking_code"),
                "status", "ISSUE".equals(status) ? "DISCREPANCY" : status,
                "received_at", o.get("received_at"),
                "discrepancy_report", o.get("issue_reason"),
                "created_at", o.get("created_at"),
                "insured_value", null,
                "sender", null,
                "warehouse", o.get("warehouse_name") == null ? null
                        : map("name", o.get("warehouse_name"), "address", o.get("warehouse_address")),
                "events", events,
                "discrepancy", discrepancy,
                // v0.8 mục 5.4, 5.6: ảnh xác nhận và checklist 4 mục của Operations (Auction đối chiếu khi kiểm tra hàng)
                "photos", photoUrls(o.get("photos")),
                "checklist", o.get("checklist") == null ? null : json.readValue(o.get("checklist").toString(), Map.class),
                "receive_note", o.get("receive_note"));
    }

    @SuppressWarnings("unchecked")
    private List<String> photoUrls(Object photos) {
        if (photos == null) {
            return List.of();
        }
        List<Map<String, Object>> list = json.readValue(photos.toString(), List.class);
        return list.stream().map(p -> String.valueOf(p.get("url"))).toList();
    }

    private Map<String, Object> lastAuction(long auctionId) {
        return jdbc.queryForObject("""
                select p.product_name, coalesce(a.closed_at, a.end_time) as ended_at, a.start_price, a.reserve_price,
                       (select max(b.bid_amount) from trading.bid b where b.auction_id = a.auction_id and b.status = 'VALID') as highest_bid,
                       (select count(*) from trading.bid b where b.auction_id = a.auction_id and b.status = 'VALID') as bid_count,
                       (select count(distinct b.user_id) from trading.bid b where b.auction_id = a.auction_id and b.status = 'VALID') as bidder_count
                from auction.auction a join catalog.product p on p.product_id = a.product_id where a.auction_id = ?""",
                (rs, i) -> map("title", rs.getString("product_name"),
                        "ended_at", rs.getObject("ended_at", OffsetDateTime.class),
                        "starting_price", rs.getBigDecimal("start_price"),
                        "reserve_price", rs.getBigDecimal("reserve_price"),
                        "highest_bid", rs.getBigDecimal("highest_bid"),
                        "bid_count", rs.getLong("bid_count"),
                        "bidder_count", rs.getLong("bidder_count"),
                        "recommended_reserve", null,
                        "recommended_note", null), auctionId);
    }

    // ------------------------------------------------------------------ helpers

    private long lockOwned(long sellerId, String consignmentId) {
        long id = Ops.parse(Ops.CONSIGNMENT, consignmentId);
        List<Long> owner = jdbc.queryForList("select seller_id from ops.consignment where consignment_id = ? for update", Long.class, id);
        if (owner.isEmpty() || owner.get(0) != sellerId) {
            throw Ops.notFound();
        }
        return id;
    }

    String status(long id) {
        return jdbc.queryForObject("select status from ops.consignment where consignment_id = ?", String.class, id);
    }

    void requireStatus(long id, Set<String> allowed) {
        if (!allowed.contains(status(id))) {
            throw Ops.conflict("Consignment status does not allow this action");
        }
    }

    void setStatus(long id, String status) {
        jdbc.update("update ops.consignment set status = ?, updated_at = now() where consignment_id = ?", status, id);
    }

    private static String str(Map<String, Object> input, String key, String fallback) {
        Object v = input == null ? null : input.get(key);
        return v == null ? fallback : v.toString();
    }

    private static String token(int bytes) {
        byte[] b = new byte[bytes];
        RANDOM.nextBytes(b);
        return HexFormat.of().withUpperCase().formatHex(b);
    }
}
