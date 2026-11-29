package com.nexus.backend.staffops.finance;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Số tiền hoàn cho một khiếu nại trả hàng, tính từ số tiền Buyer thực trả trên đơn (REF-NEW-01: trước đây chỉ lấy đơn giá x số lượng
 * + ship, bỏ sót VAT). Dùng chung cho màn Finance (đề xuất hoàn) và màn khiếu nại của Buyer / Support (số tiền hoàn dự kiến).
 * <ul>
 *   <li>Tiền hàng đã trả = total_amount + deposit_applied - phí ship - nợ cũ thu hộ (debt_collected): gồm VAT, đã trừ giảm giá; cọc cấn trừ là tiền
 *       Buyer đã trả trước checkout nên cộng deposit_applied vào total_amount (phần còn lại thu tại checkout).</li>
 *   <li>Trả một phần: hoàn phần tiền hàng đã trả theo tỷ lệ (đơn giá x số lượng trả) / tiền hàng của đơn, làm tròn đồng.</li>
 *   <li>Yêu cầu làm đủ cả đơn (cộng các yêu cầu đã hoàn): hoàn phần còn lại = tiền hàng đã trả + phí ship lượt đi - đã hoàn trước,
 *       nên tổng hoàn đúng bằng số đã thu (trừ nợ cũ), phí ship chỉ hoàn một lần và không lệch vì làm tròn.</li>
 * </ul>
 */
public final class ClaimRefund {

    public record Amount(BigDecimal goods, BigDecimal shipping, BigDecimal total, boolean wholeOrder) {
    }

    private ClaimRefund() {
    }

    public static Amount of(JdbcTemplate jdbc, long complaintId) {
        Map<String, Object> r = jdbc.queryForMap("""
                select c.quantity, op.unit_price, o.subtotal_amount, o.shipping_fee, o.total_amount, o.deposit_applied, o.debt_collected,
                       (select coalesce(sum(x.quantity), 0) from trading.order_product x where x.order_id = c.order_id) as order_quantity,
                       (select coalesce(sum(x.unit_price * x.quantity), 0) from trading.order_product x where x.order_id = c.order_id) as order_goods,
                       (select coalesce(sum(o2.quantity), 0) from ops.complaint o2
                        where o2.order_id = c.order_id and o2.status = 'REFUNDED' and o2.complaint_id <> c.complaint_id) as refunded_qty,
                       (select coalesce(sum(f.amount), 0) from commerce.complaint_refund f join ops.complaint o3 on o3.complaint_id = f.complaint_id
                        where o3.order_id = c.order_id and o3.complaint_id <> c.complaint_id) as refunded_amount
                from ops.complaint c
                join commerce.orders o on o.order_id = c.order_id
                left join trading.order_product op on op.order_id = c.order_id and op.product_id = c.product_id
                where c.complaint_id = ?""", complaintId);
        int qty = ((Number) r.get("quantity")).intValue();
        boolean whole = qty + ((Number) r.get("refunded_qty")).intValue() >= ((Number) r.get("order_quantity")).intValue();
        BigDecimal ship = nz(r.get("shipping_fee"));
        BigDecimal goodsPaid = nz(r.get("total_amount")).add(nz(r.get("deposit_applied")))
                .subtract(ship).subtract(nz(r.get("debt_collected"))).max(BigDecimal.ZERO);
        if (whole) {
            BigDecimal remaining = goodsPaid.add(ship).subtract(nz(r.get("refunded_amount"))).max(BigDecimal.ZERO);
            BigDecimal shipPart = ship.min(remaining);
            return new Amount(remaining.subtract(shipPart), shipPart, remaining, true);
        }
        BigDecimal lineValue = nz(r.get("unit_price")).multiply(BigDecimal.valueOf(qty));
        BigDecimal orderGoods = nz(r.get("order_goods")).signum() > 0 ? nz(r.get("order_goods")) : nz(r.get("subtotal_amount"));
        BigDecimal goods = orderGoods.signum() > 0
                ? goodsPaid.multiply(lineValue).divide(orderGoods, 0, RoundingMode.HALF_UP).min(goodsPaid)
                : lineValue;
        return new Amount(goods, BigDecimal.ZERO, goods, false);
    }

    private static BigDecimal nz(Object v) {
        return v == null ? BigDecimal.ZERO : (BigDecimal) v;
    }
}
