package com.nexus.backend.staffops.consignment;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import java.math.BigDecimal;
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
 * → SCHEDULED (AUCTION xếp phiên) → UNSOLD (không bán được, có thể đăng lại). Seller rút được trước khi trả phí.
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

    public ConsignmentService(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, OpsTasks tasks, OpsSettings settings) {
        this.jdbc = opsJdbc.template();
        this.tasks = tasks;
        this.settings = settings;
    }

    // ------------------------------------------------------------------ Seller

    /** POST /seller/consignments: chỉ sản phẩm APPROVED trong Kho Ký Gửi của chính seller (BR-INV-06), không duyệt lại */
    @Transactional
    public Map<String, Object> create(long sellerId, String productId, String serviceType, BigDecimal desiredReserve) {
        long pid = Ops.parse(PublicId.PRODUCT, Ops.required(productId, "product_id"));
        String type = Ops.oneOf(Ops.required(serviceType, "service_type"), "service_type", List.of("ONLINE", "PREMIUM"));
        if (desiredReserve != null && desiredReserve.signum() <= 0) {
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

    @Transactional
    public Map<String, Object> accept(long sellerId, String consignmentId, String proposalId) {
        long id = lockOwned(sellerId, consignmentId);
        long pid = Ops.parse(Ops.PROPOSAL, proposalId);
        requireStatus(id, Set.of("PROPOSED"));
        int updated = jdbc.update("update ops.consignment_proposal set status = 'ACCEPTED' where proposal_id = ? and consignment_id = ? and status = 'ACTIVE'", pid, id);
        if (updated == 0) {
            throw Ops.conflict("Proposal is no longer active");
        }
        setStatus(id, "ACCEPTED");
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

    /** Rút yêu cầu trước khi trả phí; sau khi trả phí cần BA chốt BR-CON-02 nên chặn */
    @Transactional
    public Map<String, Object> withdraw(long sellerId, String consignmentId) {
        long id = lockOwned(sellerId, consignmentId);
        requireStatus(id, WITHDRAWABLE);
        jdbc.update("update ops.consignment_proposal set status = 'SUPERSEDED' where consignment_id = ? and status = 'ACTIVE'", id);
        setStatus(id, "WITHDRAWN");
        tasks.cancelActive(REF_TYPE, id, "WITHDRAWN");
        return detail(id);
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
        jdbc.update("update ops.consignment set status = 'FEE_PAID', fee_paid_at = now(), updated_at = now() where consignment_id = ?", id);
        if ("PREMIUM".equals(row(id).get("service_type"))) {
            Long warehouse = jdbc.queryForObject("""
                    select coalesce((select i.warehouse_id from catalog.inventory i join ops.consignment c on c.product_id = i.product_id
                                     where c.consignment_id = ? order by i.inventory_id limit 1),
                                    (select min(warehouse_id) from catalog.warehouse))""", Long.class, id);
            long inbound = jdbc.queryForObject("""
                    insert into ops.inbound_order (consignment_id, warehouse_id, status, seal_code, tracking_code)
                    values (?, ?, 'IN_TRANSIT', ?, ?) returning inbound_id""", Long.class,
                    id, warehouse, "SL-" + token(4), "NX" + token(5));
            setStatus(id, "INBOUND_CREATED");
            tasks.open(TaskTypes.INBOUND_RECEIVE, "INBOUND", inbound, settings.slaInbound);
        }
        return map("payment_url", null, "consignment", detail(id));
    }

    /** Đấu giá lại sau UNSOLD (BR-CON-03): không thu thêm phí, hồ sơ quay lại hàng đợi AUCTION để xếp phiên */
    @Transactional
    public Map<String, Object> relist(long sellerId, String consignmentId, Map<String, Object> input) {
        long id = lockOwned(sellerId, consignmentId);
        requireStatus(id, Set.of("UNSOLD"));
        Map<String, Object> request = map(
                "reserve_option", Ops.oneOf(str(input, "reserve_option", "KEEP"), "reserve_option", List.of("KEEP", "RECOMMENDED", "CUSTOM")),
                "reserve_price", input == null ? null : input.get("reserve_price"),
                "schedule_preference", Ops.oneOf(str(input, "schedule_preference", "NEXT_FIT"), "schedule_preference",
                        List.of("NEXT_FIT", "WEEKEND_EVENING", "THEMED")),
                "note", input == null ? null : input.get("note"),
                "submitted_at", Ops.now());
        jdbc.update("update ops.consignment set relist_request = ?::jsonb, updated_at = now() where consignment_id = ?",
                json.writeValueAsString(request), id);
        tasks.open(TaskTypes.CONSIGNMENT_REQUEST, REF_TYPE, id, settings.slaConsignment);
        return detail(id);
    }

    /** Seller phản hồi biên bản sai lệch nhập kho: ACCEPT = chấp nhận hiện trạng (hồ sơ được xếp phiên), DISPUTE = khiếu nại */
    @Transactional
    public Map<String, Object> respondDiscrepancy(long sellerId, String consignmentId, String decision, String note) {
        long id = lockOwned(sellerId, consignmentId);
        String d = Ops.oneOf(Ops.required(decision, "decision"), "decision", List.of("ACCEPT", "DISPUTE"));
        requireStatus(id, Set.of("DISCREPANCY"));
        int updated = jdbc.update("""
                update ops.inbound_order set seller_response = ?, response_note = ?, responded_at = now()
                where consignment_id = ? and status = 'ISSUE' and seller_response is null""", d, Ops.blankToNull(note), id);
        if (updated == 0) {
            throw Ops.conflict("Discrepancy already answered");
        }
        if ("ACCEPT".equals(d)) {
            setStatus(id, "RECEIVED");
        }
        return detail(id);
    }

    // ------------------------------------------------------------------ đọc dùng chung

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
                "discrepancy", discrepancy);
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
