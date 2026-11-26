package com.nexus.backend.order.service;

import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.repository.OrderRepository;
import com.nexus.backend.staffops.common.Ops;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Doanh thu Mua trên sàn của Seller (trang Doanh thu, tách khỏi doanh thu đấu giá).
 * - Đã bán: đơn đã giao (DELIVERED, COMPLETED, RETURN_REQUESTED). Tiền hàng, phí sàn và thực nhận lấy từ khoản payout
 *   nếu đã có (đã trừ phần hoàn cho người mua), chưa có thì tính theo đơn: tiền hàng - phí 6% + 3.000đ đã chốt lúc đặt.
 * - Đang xử lý: đơn đã thanh toán hoặc COD đang chờ xác nhận / chờ GHN / đang giao.
 * - Đã giải ngân: payout RELEASED (tiền đã vào ví Seller); chờ giải ngân = thực nhận của đơn đã bán chưa giải ngân.
 * - Trả hàng: đơn có yêu cầu trả hàng đang mở hoặc đã hoàn tiền (khiếu nại bị từ chối / đóng thì đơn về lại Đã bán). Tiền của đơn
 *   bị tạm giữ, không tính vào doanh thu; trả một phần thì phần còn lại (payout sau khi trừ phần hoàn) vẫn tính khi đã hoàn tiền.
 * - Hết hạn thanh toán (EXPIRED / FAILED) và Huỷ / giao thất bại tách riêng, không tính vào doanh thu.
 */
@Service
public class SellerRevenueService {

    static final Set<String> SOLD = Set.of("DELIVERED", "COMPLETED", "RETURN_REQUESTED");
    static final Set<String> IN_PROGRESS = Set.of("PENDING_CONFIRMATION", "CONFIRMED", "SHIPPING");
    static final Set<String> PAYMENT_EXPIRED = Set.of("EXPIRED", "FAILED");
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("yyyy-MM");
    /** Số đơn gần nhất trả về cho bảng chi tiết */
    static final int RECENT_ORDERS = 100;
    /** Số tháng của biểu đồ */
    static final int MONTHS = 6;

    private final JdbcTemplate jdbc;

    public SellerRevenueService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> directSale(long sellerId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select o.order_id, o.order_status, o.payment_method_code, o.order_time, o.subtotal_amount, o.platform_fee,
                       coalesce(o.completed_at, (select max(s.delivered_at) from logistics.shipment s where s.order_id = o.order_id)) as delivered_at,
                       (select coalesce(op.product_snapshot->>'product_name', p.product_name) from trading.order_product op
                        join catalog.product p on p.product_id = op.product_id where op.order_id = o.order_id
                        order by op.order_product_id limit 1) as product_name,
                       (select count(*) from trading.order_product op where op.order_id = o.order_id) as line_count,
                       py.status as payout_status, py.gross_amount as payout_gross, py.platform_fee as payout_fee,
                       py.net_amount as payout_net, py.released_at,
                       o.payment_status, o.total_amount, o.cancel_reason, o.cancelled_by, o.cancel_penalty_points,
                       h.actor_type as closed_by, h.changed_at as closed_at,
                       (select coalesce(sum(r.amount), 0) from commerce.complaint_refund r join ops.complaint c on c.complaint_id = r.complaint_id
                        where c.order_id = o.order_id) as return_refunded,
                       rc.complaint_id as rc_id, rc.status as rc_status, rc.created_at as rc_created_at, rc.decision_at as rc_decision_at,
                       rc.shipped_back_at as rc_shipped_back_at, rc.returned_at as rc_returned_at, rc.return_condition_ok as rc_condition_ok,
                       rc.quantity as rc_quantity, rc.reason as rc_reason, rc.refunded_at as rc_refunded_at,
                       (select coalesce(sum(c.fee_refund), 0) from ops.complaint c where c.order_id = o.order_id and c.status = 'REFUNDED') as fee_refunded,
                       (select coalesce(sum(ch.amount), 0) from commerce.seller_charge ch where ch.order_id = o.order_id and ch.kind = 'RETURN_SHIPPING') as return_shipping_charge,
                       (select bool_and(ch.status = 'SETTLED') from commerce.seller_charge ch where ch.order_id = o.order_id and ch.kind = 'RETURN_SHIPPING') as return_shipping_settled,
                       (select bool_or(ch.settled_wallet_tx_id is not null) from commerce.seller_charge ch where ch.order_id = o.order_id and ch.kind = 'RETURN_SHIPPING') as return_shipping_from_wallet
                from commerce.orders o
                left join commerce.payout py on py.order_id = o.order_id and py.seller_id = o.seller_id
                left join lateral (select x.actor_type, x.changed_at from commerce.order_status_history x
                                   where x.order_id = o.order_id and x.status = o.order_status
                                   order by x.changed_at desc limit 1) h on true
                left join lateral (select c.complaint_id, c.status, c.created_at, c.decision_at, c.shipped_back_at, c.returned_at,
                                          c.return_condition_ok, c.quantity, c.reason,
                                          (select max(f.recorded_at) from commerce.complaint_refund f where f.complaint_id = c.complaint_id) as refunded_at
                                   from ops.complaint c
                                   where c.order_id = o.order_id and c.status in ('NEW', 'AWAITING_RETURN', 'REFUNDED')
                                   order by c.created_at desc limit 1) rc on true
                where o.seller_id = ? and o.source_type = 'DIRECT_SALE'
                order by o.order_time desc""", sellerId);

        BigDecimal soldGross = BigDecimal.ZERO;
        BigDecimal soldFee = BigDecimal.ZERO;
        BigDecimal paidOut = BigDecimal.ZERO;
        BigDecimal inProgressGross = BigDecimal.ZERO;
        long soldCount = 0;
        long inProgressCount = 0;
        long cancelledCount = 0;
        long returnCount = 0;
        long expiredCount = 0;
        Map<String, BigDecimal> byMonth = new LinkedHashMap<>();
        Map<String, Long> countByMonth = new LinkedHashMap<>();
        OffsetDateTime now = OffsetDateTime.now(VN);
        for (int i = MONTHS - 1; i >= 0; i--) {
            byMonth.put(now.minusMonths(i).format(MONTH), BigDecimal.ZERO);
        }
        List<Map<String, Object>> orders = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            String status = (String) r.get("order_status");
            boolean returning = r.get("rc_id") != null;
            boolean sold = !returning && SOLD.contains(status);
            boolean progress = !returning && IN_PROGRESS.contains(status);
            BigDecimal gross = r.get("payout_gross") != null ? (BigDecimal) r.get("payout_gross") : nz(r.get("subtotal_amount"));
            BigDecimal fee = r.get("payout_fee") != null ? (BigDecimal) r.get("payout_fee") : nz(r.get("platform_fee"));
            BigDecimal net = r.get("payout_net") != null ? (BigDecimal) r.get("payout_net") : gross.subtract(fee).max(BigDecimal.ZERO);
            String bucket = returning ? "RETURN" : sold ? "SOLD" : progress ? "IN_PROGRESS"
                    : "PAYMENT_PENDING".equals(status) ? "AWAITING_PAYMENT" : PAYMENT_EXPIRED.contains(status) ? "EXPIRED" : "CANCELLED";
            // Trả một phần đã hoàn tiền: phần còn lại của payout vẫn là doanh thu
            boolean partialKept = returning && "REFUNDED".equals(r.get("rc_status")) && r.get("payout_gross") != null && gross.signum() > 0;
            if (returning) {
                returnCount++;
            }
            if (sold || partialKept) {
                if (sold) {
                    soldCount++;
                }
                soldGross = soldGross.add(gross);
                soldFee = soldFee.add(fee);
                if ("RELEASED".equals(r.get("payout_status"))) {
                    paidOut = paidOut.add(net);
                }
                java.time.Instant at = instant(r.get("delivered_at") != null ? r.get("delivered_at") : r.get("order_time"));
                String month = at.atZone(VN).format(MONTH);
                byMonth.computeIfPresent(month, (k, v) -> v.add(gross));
                countByMonth.merge(month, 1L, Long::sum);
            } else if (progress) {
                inProgressCount++;
                inProgressGross = inProgressGross.add(gross);
            } else if ("CANCELLED".equals(bucket)) {
                cancelledCount++;
            } else if ("EXPIRED".equals(bucket)) {
                expiredCount++;
            }
            if (orders.size() < RECENT_ORDERS) {
                Map<String, Object> o = new LinkedHashMap<>();
                o.put("order_id", PublicId.format(OrderRepository.ORDER_PREFIX, ((Number) r.get("order_id")).longValue()));
                o.put("product_name", r.get("product_name"));
                o.put("line_count", r.get("line_count"));
                o.put("order_status", status);
                o.put("bucket", bucket);
                o.put("payment_method", r.get("payment_method_code"));
                o.put("order_time", instant(r.get("order_time")));
                o.put("delivered_at", instant(r.get("delivered_at")));
                o.put("gross", gross);
                o.put("platform_fee", fee);
                o.put("net", net);
                o.put("payout_status", r.get("payout_status"));
                o.put("released_at", instant(r.get("released_at")));
                o.put("counted", sold || progress || partialKept);
                if (returning) {
                    // Tiến trình trả hàng: yêu cầu → CSKH chấp thuận → người mua gửi → bạn nhận → hoàn tiền
                    Map<String, Object> ret = new LinkedHashMap<>();
                    ret.put("complaint_id", PublicId.format(Ops.COMPLAINT, ((Number) r.get("rc_id")).longValue()));
                    ret.put("status", r.get("rc_status"));
                    ret.put("reason", r.get("rc_reason"));
                    ret.put("quantity", r.get("rc_quantity"));
                    ret.put("requested_at", instant(r.get("rc_created_at")));
                    ret.put("accepted_at", instant(r.get("rc_decision_at")));
                    ret.put("shipped_back_at", instant(r.get("rc_shipped_back_at")));
                    ret.put("received_at", instant(r.get("rc_returned_at")));
                    ret.put("condition_ok", r.get("rc_condition_ok"));
                    ret.put("refunded_at", instant(r.get("rc_refunded_at")));
                    ret.put("refunded_to_buyer", nz(r.get("return_refunded")));
                    // Số gốc của đơn trước khi hoàn (payout đã bị giảm / về 0 khi hoàn toàn bộ)
                    BigDecimal feeRefunded = nz(r.get("fee_refunded"));
                    ret.put("original_gross", nz(r.get("subtotal_amount")));
                    ret.put("original_fee", nz(r.get("platform_fee")).add(feeRefunded));
                    ret.put("fee_refunded", feeRefunded);
                    // Phí gửi trả người bán chịu: trừ vào khoản giải ngân (settled = đã trừ, chưa thì trừ vào khoản sau)
                    ret.put("return_shipping_charge", nz(r.get("return_shipping_charge")));
                    ret.put("return_shipping_settled", Boolean.TRUE.equals(r.get("return_shipping_settled")));
                    ret.put("return_shipping_from_wallet", Boolean.TRUE.equals(r.get("return_shipping_from_wallet")));
                    o.put("return", ret);
                }
                if ("CANCELLED".equals(bucket) || "EXPIRED".equals(bucket)) {
                    // Đơn không tính doanh thu: ai/lúc nào đóng đơn, lý do người dùng nhập, tiền đã hoàn cho người mua
                    Map<String, Object> closed = new LinkedHashMap<>();
                    closed.put("by", r.get("cancelled_by") != null ? r.get("cancelled_by") : r.get("closed_by"));
                    closed.put("at", instant(r.get("closed_at")));
                    closed.put("reason", r.get("cancel_reason"));
                    closed.put("payment_status", r.get("payment_status"));
                    BigDecimal returned = nz(r.get("return_refunded"));
                    closed.put("refunded_to_buyer", returned.signum() > 0 ? returned
                            : "REFUNDED".equals(r.get("payment_status")) ? nz(r.get("total_amount")) : BigDecimal.ZERO);
                    closed.put("seller_penalty_points", r.get("cancel_penalty_points"));
                    o.put("closed", closed);
                }
                orders.add(o);
            }
        }
        // Phí gửi trả Seller chịu của đơn Mua trên sàn: trừ khỏi thực nhận. Khoản đã trừ vào một payout thì net của payout đó đã giảm,
        // nên "chờ giải ngân" phải trừ phần này để không tính hai lần.
        Map<String, Object> charges = jdbc.queryForMap("select coalesce(sum(ch.amount), 0) as total,"
                + " coalesce(sum(ch.amount) filter (where ch.status = 'OPEN'), 0) as open,"
                + " coalesce(sum(ch.amount) filter (where ch.settled_payout_id is not null), 0) as via_payout"
                + " from commerce.seller_charge ch join commerce.orders o on o.order_id = ch.order_id"
                + " where ch.seller_id = ? and o.source_type = 'DIRECT_SALE'", sellerId);
        BigDecimal chargeTotal = nz(charges.get("total"));
        BigDecimal soldNet = soldGross.subtract(soldFee).subtract(chargeTotal);
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("sold_gross", soldGross);
        summary.put("sold_fee", soldFee);
        summary.put("sold_net", soldNet);
        summary.put("sold_count", soldCount);
        summary.put("paid_out", paidOut);
        summary.put("awaiting_payout", soldGross.subtract(soldFee).subtract(paidOut).subtract(nz(charges.get("via_payout"))).max(BigDecimal.ZERO));
        summary.put("return_charges", chargeTotal);
        summary.put("return_charges_open", nz(charges.get("open")));
        summary.put("in_progress_gross", inProgressGross);
        summary.put("in_progress_count", inProgressCount);
        summary.put("cancelled_count", cancelledCount);
        summary.put("return_count", returnCount);
        summary.put("expired_count", expiredCount);

        List<Map<String, Object>> months = new ArrayList<>();
        byMonth.forEach((k, v) -> months.add(Map.of("month", k, "gross", v, "count", countByMonth.getOrDefault(k, 0L))));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("summary", summary);
        out.put("months", months);
        out.put("orders", orders);
        return out;
    }

    /** JdbcTemplate trả timestamptz dạng java.sql.Timestamp: đổi sang Instant để JSON ra chuỗi ISO */
    private static java.time.Instant instant(Object v) {
        return v instanceof java.sql.Timestamp t ? t.toInstant() : v instanceof OffsetDateTime o ? o.toInstant() : null;
    }

    private static BigDecimal nz(Object v) {
        return v == null ? BigDecimal.ZERO : (BigDecimal) v;
    }
}
