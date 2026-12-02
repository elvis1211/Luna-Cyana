package com.nexus.backend.staffops.session;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.AuditAction;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.auction.service.AuctionCloseService;
import com.nexus.backend.auction.service.AuctionCloseService.CancelOutcome;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.common.OpsSettings;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Hủy phiên đấu giá theo ngưỡng (mục 6.8, BR-STA-05, BR-AUC-06, AT-18).
 * <ul>
 *   <li>Reserve dưới ngưỡng (mặc định 50 triệu): Auction Staff có AUCTION.CANCEL hủy ngay, bắt buộc lý do (bằng chứng tuỳ chọn).</li>
 *   <li>Reserve từ ngưỡng trở lên: tạo đơn PENDING, báo mọi Admin; Admin duyệt thì mới hủy, từ chối bắt buộc ghi chú.</li>
 *   <li>Admin tự gọi hủy thì không cần trình duyệt.</li>
 * </ul>
 * Hủy chỉ áp dụng phiên SCHEDULED/ACTIVE; hoàn 100% cọc, không phạt ai, không sửa lịch sử bid/người thắng.
 * Phiên cũ không có Reserve thì dùng giá khởi điểm để so ngưỡng.
 */
@Service
public class AuctionCancelService {

    public static final String PREFIX = "ACR";
    private static final int MAX_REASON = 500;
    private static final int MAX_EVIDENCE = 10;
    private static final int MAX_URL = 2048;
    private static final List<String> STATUSES = List.of("PENDING", "APPROVED", "REJECTED", "WITHDRAWN", "VOID");

    private final JdbcTemplate jdbc;
    private final AuctionCloseService closer;
    private final OpsSettings settings;
    private final AuditService audit;
    private final ObjectMapper json = new ObjectMapper();

    public AuctionCancelService(OpsJdbc opsJdbc, AuctionCloseService closer, OpsSettings settings, AuditService audit) {
        this.jdbc = opsJdbc.template();
        this.closer = closer;
        this.settings = settings;
        this.audit = audit;
    }

    /**
     * POST /staff/auctions/{id}/cancel. Dưới ngưỡng hoặc người gọi là Admin: hủy ngay (đơn APPROVED, direct).
     * Từ ngưỡng: đơn PENDING chờ Admin. Mỗi phiên chỉ có một đơn PENDING.
     */
    @Transactional
    public Map<String, Object> request(long actorId, boolean admin, String auctionId, String reason, List<String> evidence) {
        long id = Ops.parse(PublicId.AUCTION, auctionId);
        String why = reason(reason);
        List<String> proofs = evidence(evidence);
        Map<String, Object> a = lockAuction(id);
        requireCancellable(a);
        if (jdbc.queryForObject("select count(*) from ops.auction_cancel_request where auction_id = ? and status = 'PENDING'",
                Long.class, id) > 0) {
            throw Ops.conflict("This auction already has a pending cancellation request");
        }
        BigDecimal reserve = reserveOf(a);
        BigDecimal threshold = settings.cancelAdminThreshold;
        boolean direct = admin || reserve.compareTo(threshold) < 0;
        long bids = validBids(id);
        Long requestId = jdbc.queryForObject("""
                insert into ops.auction_cancel_request (auction_id, reserve_price, threshold, reason, evidence, requested_by,
                    status, direct, bid_count)
                values (?, ?, ?, ?, cast(? as jsonb), ?, ?, ?, ?) returning request_id""", Long.class,
                id, reserve, threshold, why, json.writeValueAsString(proofs), actorId,
                direct ? "APPROVED" : "PENDING", direct, (int) bids);
        String target = PublicId.format(PublicId.AUCTION, id);
        if (direct) {
            execute(requestId, id, actorId, why, proofs, null, null, List.of());
        } else {
            audit.record(actorId, "AUCTION_CANCEL_REQUESTED", "AUCTION", target, why, proofs.isEmpty() ? null : proofs,
                    map("status", a.get("status")), map("request_id", Ops.id(PREFIX, requestId), "reserve_price", reserve,
                            "threshold", threshold));
            notifyAdmins(requestId, a, reserve, why);
        }
        return detail(Ops.id(PREFIX, requestId));
    }

    /** Người lập rút đơn PENDING của mình. */
    @Transactional
    public Map<String, Object> withdraw(long actorId, String requestId) {
        long rid = Ops.parse(PREFIX, requestId);
        Map<String, Object> r = lockRequest(rid);
        requirePending(r);
        if (((Number) r.get("requested_by")).longValue() != actorId) {
            throw new com.nexus.backend.common.exception.ApiException(org.springframework.http.HttpStatus.FORBIDDEN,
                    "Only the requester can withdraw this request");
        }
        jdbc.update("update ops.auction_cancel_request set status = 'WITHDRAWN', decided_by = ?, decided_at = now() where request_id = ?",
                actorId, rid);
        return detail(requestId);
    }

    /**
     * Admin duyệt / từ chối đơn PENDING. Duyệt: hủy phiên ngay; nếu phiên đã không còn SCHEDULED/ACTIVE (đã kết thúc trong lúc chờ)
     * thì đơn chuyển VOID, không đổi phiên. Từ chối: bắt buộc ghi chú. Báo kết quả cho người lập đơn.
     */
    @Transactional
    public Map<String, Object> decide(long adminId, String requestId, boolean approve, String note) {
        return decide(adminId, requestId, approve, note, List.of());
    }

    /** documents: văn bản Admin đối chiếu đã lưu (OpsFiles), ghi kèm quyết định và audit. */
    @Transactional
    public Map<String, Object> decide(long adminId, String requestId, boolean approve, String note, List<Map<String, Object>> documents) {
        long rid = Ops.parse(PREFIX, requestId);
        Map<String, Object> r = lockRequest(rid);
        requirePending(r);
        String decisionNote = approve ? Ops.blankToNull(note) : Ops.required(note, "note");
        long auctionId = ((Number) r.get("auction_id")).longValue();
        String target = PublicId.format(PublicId.AUCTION, auctionId);
        String outcome;
        if (!approve) {
            jdbc.update("""
                    update ops.auction_cancel_request set status = 'REJECTED', decided_by = ?, decided_at = now(), decision_note = ?
                    where request_id = ?""", adminId, decisionNote, rid);
            audit.record(adminId, "AUCTION_CANCEL_REJECTED", "AUCTION", target, decisionNote, null,
                    map("request_status", "PENDING"), map("request_status", "REJECTED"));
            outcome = "REJECTED";
        } else {
            Map<String, Object> a = lockAuction(auctionId);
            if (!List.of("SCHEDULED", "ACTIVE").contains(a.get("status"))) {
                jdbc.update("""
                        update ops.auction_cancel_request set status = 'VOID', decided_by = ?, decided_at = now(),
                               decision_note = coalesce(?, 'Phiên đã ở trạng thái ' || ?) where request_id = ?""",
                        adminId, decisionNote, a.get("status"), rid);
                outcome = "VOID";
            } else {
                jdbc.update("""
                        update ops.auction_cancel_request set status = 'APPROVED', decided_by = ?, decided_at = now(), decision_note = ?,
                               bid_count = ? where request_id = ?""", adminId, decisionNote, (int) validBids(auctionId), rid);
                List<String> proofs = proofs(r.get("evidence"));
                execute(rid, auctionId, adminId, (String) r.get("reason"), proofs, ((Number) r.get("requested_by")).longValue(),
                        decisionNote, documents);
                outcome = "APPROVED";
            }
        }
        notifyRequester(rid, r, outcome, decisionNote);
        return detail(requestId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> list(String status, String auctionId, Integer page, Integer size) {
        String s = Ops.blankToNull(Ops.upper(status));
        if (s != null) {
            Ops.oneOf(s, "status", STATUSES);
        }
        Long aid = Ops.blankToNull(auctionId) == null ? null : Ops.parse(PublicId.AUCTION, auctionId);
        int p = Ops.page(page);
        int z = Ops.size(size);
        String where = " where (cast(? as varchar) is null or r.status = ?) and (cast(? as bigint) is null or r.auction_id = ?)";
        long total = jdbc.queryForObject("select count(*) from ops.auction_cancel_request r" + where, Long.class, s, s, aid, aid);
        List<Map<String, Object>> rows = jdbc.queryForList(SELECT + where
                + " order by (r.status = 'PENDING') desc, r.created_at desc limit ? offset ?", s, s, aid, aid, z, (p - 1) * z);
        List<Map<String, Object>> data = new ArrayList<>();
        rows.forEach(row -> data.add(view(row)));
        return map("data", data, "pagination", Ops.pagination(p, z, total), "threshold", settings.cancelAdminThreshold);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> detail(String requestId) {
        long rid = Ops.parse(PREFIX, requestId);
        List<Map<String, Object>> rows = jdbc.queryForList(SELECT + " where r.request_id = ?", rid);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        return view(rows.get(0));
    }

    /** Ngưỡng và quyền hủy của một phiên, cho màn theo dõi (Auction biết trước là tự hủy được hay phải trình Admin). */
    @Transactional(readOnly = true)
    public Map<String, Object> policy(long auctionId) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "select status, reserve_price, start_price from auction.auction where auction_id = ?", auctionId);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> a = rows.get(0);
        BigDecimal reserve = reserveOf(a);
        List<String> pending = jdbc.query("""
                select request_id from ops.auction_cancel_request where auction_id = ? and status = 'PENDING'""",
                (rs, i) -> Ops.id(PREFIX, rs.getLong(1)), auctionId);
        return map("cancellable", List.of("SCHEDULED", "ACTIVE").contains(a.get("status")) && pending.isEmpty(),
                "reserve_price", reserve, "threshold", settings.cancelAdminThreshold,
                "requires_admin", reserve.compareTo(settings.cancelAdminThreshold) >= 0,
                "pending_request_id", pending.isEmpty() ? null : pending.get(0));
    }

    // ------------------------------------------------------------------ helpers

    private static final String SELECT = """
            select r.*, a.status as auction_status, a.start_time, a.end_time, p.product_name,
                   coalesce(pr.full_name, u.user_name, u.user_mail) as requester_name,
                   coalesce(pd.full_name, d.user_name, d.user_mail) as decider_name
            from ops.auction_cancel_request r
            join auction.auction a on a.auction_id = r.auction_id
            join catalog.product p on p.product_id = a.product_id
            join identity.users u on u.user_id = r.requested_by
            left join identity.profile pr on pr.user_id = r.requested_by
            left join identity.users d on d.user_id = r.decided_by
            left join identity.profile pd on pd.user_id = r.decided_by""";

    private Map<String, Object> view(Map<String, Object> r) {
        long auctionId = ((Number) r.get("auction_id")).longValue();
        return map(
                "request_id", Ops.id(PREFIX, ((Number) r.get("request_id")).longValue()),
                "auction_id", PublicId.format(PublicId.AUCTION, auctionId),
                "product_name", r.get("product_name"),
                "auction_status", r.get("auction_status"),
                "start_time", r.get("start_time"),
                "end_time", r.get("end_time"),
                "reserve_price", r.get("reserve_price"),
                "threshold", r.get("threshold"),
                "reason", r.get("reason"),
                "evidence", proofs(r.get("evidence")),
                "status", r.get("status"),
                "direct", r.get("direct"),
                "bid_count", r.get("bid_count"),
                "refunded_deposits", r.get("refunded_deposits"),
                "requested_by", map("user_id", PublicId.format(PublicId.USER, ((Number) r.get("requested_by")).longValue()),
                        "name", r.get("requester_name")),
                "decided_by", r.get("decided_by") == null ? null
                        : map("user_id", PublicId.format(PublicId.USER, ((Number) r.get("decided_by")).longValue()), "name", r.get("decider_name")),
                "decided_at", r.get("decided_at"),
                "decision_note", r.get("decision_note"),
                "created_at", r.get("created_at"));
    }

    /**
     * Hủy thật: đổi phiên, hoàn cọc, ghi số cọc đã hoàn vào đơn, audit AUCTION_CANCELLED. Huỷ qua duyệt của Admin thì audit ghi cả
     * lý do quyết định của Admin và văn bản đối chiếu (trước đây chỉ có lý do Staff đề nghị).
     */
    private void execute(long requestId, long auctionId, long actorId, String reason, List<String> proofs, Long requester,
                         String decisionNote, List<Map<String, Object>> documents) {
        CancelOutcome outcome = closer.cancel(auctionId, actorId, reason, json.writeValueAsString(proofs));
        jdbc.update("update ops.auction_cancel_request set refunded_deposits = ?, decided_at = coalesce(decided_at, now()), "
                + "decided_by = coalesce(decided_by, ?) where request_id = ?", outcome.refundedDeposits(), actorId, requestId);
        String auditReason = requester == null ? reason
                : "Quyết định Admin: " + (decisionNote == null ? "(không ghi chú)" : decisionNote) + " | Lý do đề nghị: " + reason;
        Map<String, Object> after = map("status", "CANCELLED", "request_id", Ops.id(PREFIX, requestId), "refunded_deposits", outcome.refundedDeposits(),
                "requested_by", requester == null ? null : PublicId.format(PublicId.USER, requester));
        if (requester != null) {
            after.put("decision_note", decisionNote);
            after.put("decision_documents", documents);
        }
        audit.record(actorId, AuditAction.AUCTION_CANCELLED, "AUCTION", PublicId.format(PublicId.AUCTION, auctionId), auditReason,
                proofs.isEmpty() ? null : proofs, map("status", outcome.previousStatus()), after);
    }

    private Map<String, Object> lockAuction(long id) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select a.auction_id, a.status, a.reserve_price, a.start_price, p.product_name
                from auction.auction a join catalog.product p on p.product_id = a.product_id
                where a.auction_id = ? for update of a""", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        return rows.get(0);
    }

    private Map<String, Object> lockRequest(long rid) {
        List<Map<String, Object>> rows = jdbc.queryForList("select * from ops.auction_cancel_request where request_id = ? for update", rid);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        return rows.get(0);
    }

    private static void requireCancellable(Map<String, Object> a) {
        if (!List.of("SCHEDULED", "ACTIVE").contains(a.get("status"))) {
            throw Ops.conflict("Only SCHEDULED or ACTIVE auctions can be cancelled (current: " + a.get("status") + ")");
        }
    }

    private static void requirePending(Map<String, Object> r) {
        if (!"PENDING".equals(r.get("status"))) {
            throw Ops.conflict("Request is no longer pending (current: " + r.get("status") + ")");
        }
    }

    private static BigDecimal reserveOf(Map<String, Object> a) {
        BigDecimal reserve = (BigDecimal) a.get("reserve_price");
        return reserve != null ? reserve : (BigDecimal) a.get("start_price");
    }

    private long validBids(long auctionId) {
        return jdbc.queryForObject("select count(*) from trading.bid where auction_id = ? and status = 'VALID'", Long.class, auctionId);
    }

    private static String reason(String reason) {
        String r = Ops.required(reason, "reason").trim();
        if (r.length() > MAX_REASON) {
            throw Ops.badRequest("reason must be at most " + MAX_REASON + " characters");
        }
        return r;
    }

    private static List<String> evidence(List<String> evidence) {
        if (evidence == null) {
            return List.of();
        }
        List<String> out = evidence.stream().filter(e -> e != null && !e.isBlank()).map(String::trim).toList();
        if (out.size() > MAX_EVIDENCE) {
            throw Ops.badRequest("At most " + MAX_EVIDENCE + " evidence items are allowed");
        }
        for (String e : out) {
            if (e.length() > MAX_URL || !(e.startsWith("http://") || e.startsWith("https://") || e.startsWith("/"))) {
                throw Ops.badRequest("evidence must be http(s) URLs or uploaded paths");
            }
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private List<String> proofs(Object raw) {
        if (raw == null) {
            return List.of();
        }
        try {
            return json.readValue(raw.toString(), List.class);
        } catch (RuntimeException ex) {
            return List.of();
        }
    }

    private void notifyAdmins(long requestId, Map<String, Object> a, BigDecimal reserve, String why) {
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select ru.user_id, 'AUCTION_CANCEL_REQUEST', ?, ?, ?, 'auc-cancel:' || ? || ':' || ru.user_id
                from identity.role_user ru join identity.role r using (role_id)
                where upper(r.role_name) = 'ADMIN'
                on conflict (source_key) do nothing""",
                "Đơn hủy phiên chờ duyệt",
                a.get("product_name") + " (giá sàn " + com.nexus.backend.auction.service.WinnerPaymentClock.vnd(reserve) + "). Lý do: " + why,
                "/admin/auction-cancellations/" + Ops.id(PREFIX, requestId), requestId);
    }

    private void notifyRequester(long requestId, Map<String, Object> r, String outcome, String note) {
        String title = switch (outcome) {
            case "APPROVED" -> "Admin đã duyệt hủy phiên";
            case "REJECTED" -> "Admin từ chối hủy phiên";
            default -> "Đơn hủy phiên không còn hiệu lực";
        };
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                values (?, 'AUCTION_CANCEL_DECISION', ?, ?, ?, ?) on conflict (source_key) do nothing""",
                ((Number) r.get("requested_by")).longValue(), title,
                note == null ? "Phiên " + PublicId.format(PublicId.AUCTION, ((Number) r.get("auction_id")).longValue()) : note,
                "/staff/auction/cancellations/" + Ops.id(PREFIX, requestId), "auc-cancel-decision:" + requestId);
    }
}
