package com.nexus.backend.staffops.support;

import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.common.OpsSettings;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Hệ quả tài chính của một Return đã hoàn tiền cho Buyer (mục 4.6, 7.2, 7.5, 7.6; BR-FEE-04, BR-FEE-05):
 * <ul>
 *   <li>Mua trên sàn trả một phần: hoàn cho Seller 6% phần trả, giữ 3.000đ của đơn. Trả toàn bộ: phí 0, kể cả 3.000đ.</li>
 *   <li>Đấu giá (luôn trả nguyên lô): hoàn 100% hoa hồng; phí ký gửi không hoàn.</li>
 *   <li>Đơn trả toàn bộ: RETURNED, khoản giải ngân CANCELLED. Trả một phần: giảm tiền hàng và phí của khoản giải ngân.</li>
 *   <li>Phí gửi trả do Seller chịu (lý do hợp lệ, không phải hư do vận chuyển): khoản phải thu của Seller. Trừ thẳng vào Ví Luna
 *       Cyana nếu đủ số dư (chốt 26/11/2026), không đủ thì trừ vào khoản giải ngân chưa chi; chưa trừ được thì để OPEN và trừ sau.</li>
 * </ul>
 */
@Service
public class ReturnSettlementService {

    private final JdbcTemplate jdbc;
    private final OpsSettings settings;

    public ReturnSettlementService(OpsJdbc opsJdbc, OpsSettings settings) {
        this.jdbc = opsJdbc.template();
        this.settings = settings;
    }

    /** Gọi trong transaction hoàn tiền, sau khi khiếu nại đã chuyển REFUNDED. Trả về phí hoàn cho Seller. */
    @Transactional(propagation = Propagation.MANDATORY)
    public BigDecimal applyRefund(long complaintId) {
        Map<String, Object> c = jdbc.queryForMap("""
                select c.order_id, c.seller_id, c.quantity, c.return_shipping_payer, c.return_shipping_fee, op.unit_price,
                       o.platform_fee as order_fee,
                       (o.source_type in ('AUCTION', 'BUY_NOW')
                        or exists (select 1 from commerce.auction_settlement s where s.order_id = o.order_id)) as auction,
                       (select coalesce(sum(x.quantity), 0) from trading.order_product x where x.order_id = o.order_id) as order_quantity
                from ops.complaint c join commerce.orders o on o.order_id = c.order_id
                left join trading.order_product op on op.order_id = c.order_id and op.product_id = c.product_id
                where c.complaint_id = ? for update of o""", complaintId);
        long orderId = ((Number) c.get("order_id")).longValue();
        Long sellerId = c.get("seller_id") == null ? null : ((Number) c.get("seller_id")).longValue();
        boolean auction = Boolean.TRUE.equals(c.get("auction"));
        BigDecimal unit = c.get("unit_price") == null ? BigDecimal.ZERO : (BigDecimal) c.get("unit_price");
        BigDecimal itemValue = unit.multiply(BigDecimal.valueOf(((Number) c.get("quantity")).longValue()));
        long returnedQty = jdbc.queryForObject("select coalesce(sum(quantity), 0) from ops.complaint where order_id = ? and status = 'REFUNDED'",
                Long.class, orderId);
        boolean whole = auction || returnedQty >= ((Number) c.get("order_quantity")).longValue();

        List<Map<String, Object>> payouts = sellerId == null ? List.of() : jdbc.queryForList("""
                select * from commerce.payout where order_id = ? and seller_id = ? and status <> 'RELEASED' for update""", orderId, sellerId);
        Map<String, Object> payout = payouts.isEmpty() ? null : payouts.get(0);

        BigDecimal orderFee = c.get("order_fee") == null ? BigDecimal.ZERO : (BigDecimal) c.get("order_fee");
        BigDecimal feeRefund;
        if (auction) {
            // Hoa hồng đấu giá nằm trên khoản giải ngân (6% giá chốt), hoàn 100%
            feeRefund = payout != null ? (BigDecimal) payout.get("platform_fee")
                    : itemValue.multiply(settings.commissionAuction).setScale(0, RoundingMode.HALF_UP);
        } else if (whole) {
            feeRefund = orderFee;
        } else {
            feeRefund = itemValue.multiply(settings.commissionDirect).setScale(0, RoundingMode.HALF_UP).min(orderFee.subtract(settings.directFixedFee).max(BigDecimal.ZERO));
        }
        if (!auction) {
            jdbc.update("update commerce.orders set platform_fee = greatest(platform_fee - ?, 0) where order_id = ?", feeRefund, orderId);
        }
        jdbc.update("update ops.complaint set fee_refund = ? where complaint_id = ?", feeRefund, complaintId);

        boolean open = jdbc.queryForObject("select count(*) from ops.complaint where order_id = ? and status in ('NEW', 'AWAITING_RETURN')",
                Long.class, orderId) > 0;
        if (whole) {
            jdbc.update("update commerce.orders set order_status = 'RETURNED', returned_at = coalesce(returned_at, now()) where order_id = ?", orderId);
        } else if (!open) {
            jdbc.update("""
                    update commerce.orders set order_status = 'COMPLETED', completed_at = coalesce(completed_at, now())
                    where order_id = ? and order_status = 'RETURN_REQUESTED'""", orderId);
        }

        if (payout != null) {
            long payoutId = ((Number) payout.get("payout_id")).longValue();
            if (whole) {
                jdbc.update("""
                        update commerce.payout set gross_amount = 0, platform_fee = 0, net_amount = 0, status = 'CANCELLED',
                               hold_reason = 'Đơn đã được hoàn toàn bộ cho người mua' where payout_id = ?""", payoutId);
                // Khoản đã trừ vào payout này quay lại OPEN để trừ vào khoản sau
                jdbc.update("""
                        update commerce.seller_charge set status = 'OPEN', settled_payout_id = null, settled_at = null
                        where settled_payout_id = ?""", payoutId);
                jdbc.update("update commerce.payout set seller_charges = 0 where payout_id = ?", payoutId);
            } else {
                jdbc.update("""
                        update commerce.payout set gross_amount = greatest(gross_amount - ?, 0), platform_fee = greatest(platform_fee - ?, 0),
                               status = case when ? then status when status = 'ON_HOLD' and hold_reason = 'Đơn đang có khiếu nại'
                                             then 'NOT_ELIGIBLE' else status end,
                               hold_reason = case when ? or hold_reason <> 'Đơn đang có khiếu nại' then hold_reason else null end
                        where payout_id = ?""", itemValue, feeRefund, open, open, payoutId);
                jdbc.update("""
                        update commerce.payout set net_amount = greatest(gross_amount - platform_fee - seller_charges, 0) where payout_id = ?""",
                        payoutId);
            }
        }

        BigDecimal returnFee = (BigDecimal) c.get("return_shipping_fee");
        if (sellerId != null && "SELLER".equals(c.get("return_shipping_payer")) && returnFee != null && returnFee.signum() > 0) {
            jdbc.update("""
                    insert into commerce.seller_charge (seller_id, complaint_id, order_id, kind, amount)
                    values (?, ?, ?, 'RETURN_SHIPPING', ?) on conflict (complaint_id) do nothing""", sellerId, complaintId, orderId, returnFee);
            settleCharges(sellerId);
        }
        return feeRefund;
    }

    /** Thu các khoản Seller phải chịu đang OPEN: ví đủ số dư thì trừ ví, không thì trừ vào khoản giải ngân chưa chi đủ tiền (khoản cũ trước) */
    @Transactional
    public int settleCharges(Long sellerId) {
        List<Map<String, Object>> charges = jdbc.queryForList("""
                select charge_id, seller_id, order_id, amount from commerce.seller_charge
                where status = 'OPEN' and (cast(? as bigint) is null or seller_id = ?) order by created_at, charge_id for update skip locked""",
                sellerId, sellerId);
        int settled = 0;
        for (Map<String, Object> ch : charges) {
            BigDecimal amount = (BigDecimal) ch.get("amount");
            List<Long> wallet = jdbc.queryForList("update commerce.wallet set balance = balance - ? where user_id = ? and balance >= ? returning wallet_id",
                    Long.class, amount, ch.get("seller_id"), amount);
            if (!wallet.isEmpty()) {
                long tx = jdbc.queryForObject("insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status, order_id)"
                        + " values (?, 'RETURN_SHIPPING_FEE', ?, 'SUCCESS', ?) returning transaction_id", Long.class, wallet.get(0), amount, ch.get("order_id"));
                jdbc.update("update commerce.seller_charge set status = 'SETTLED', settled_wallet_tx_id = ?, settled_at = now() where charge_id = ?",
                        tx, ch.get("charge_id"));
                settled++;
                continue;
            }
            List<Long> target = jdbc.queryForList("""
                    select payout_id from commerce.payout
                    where seller_id = ? and status in ('NOT_ELIGIBLE', 'ELIGIBLE', 'ON_HOLD') and net_amount >= ?
                    order by created_at, payout_id limit 1 for update""", Long.class, ch.get("seller_id"), amount);
            if (target.isEmpty()) {
                continue;
            }
            jdbc.update("""
                    update commerce.payout set seller_charges = seller_charges + ?, net_amount = net_amount - ? where payout_id = ?""",
                    amount, amount, target.get(0));
            jdbc.update("update commerce.seller_charge set status = 'SETTLED', settled_payout_id = ?, settled_at = now() where charge_id = ?",
                    target.get(0), ch.get("charge_id"));
            settled++;
        }
        return settled;
    }
}
