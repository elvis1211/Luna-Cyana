package com.nexus.backend.staffops.finance;

/**
 * Một điều kiện "đủ điều kiện giải ngân" dùng chung (đặc tả D08, 7.4): hết thời gian giữ tiền (hoặc Buyer đã xác nhận nhận hàng),
 * không có khiếu nại / Return đang mở, đơn COD đã được Finance đối soát tiền về. Bộ sinh việc, bỏ tạm giữ và giải ngân cùng dùng
 * biểu thức này, nên không có đường nào (vd. tạm giữ rồi bỏ giữ, FIN-NEW-01) đưa khoản chưa đủ điều kiện ra ví Seller.
 * Biểu thức SQL dùng alias {@code py} cho commerce.payout.
 */
public final class PayoutEligibility {

    public static final String SQL = """
            py.eligible_at <= now()
            and not exists (select 1 from ops.complaint c where c.order_id = py.order_id and c.status in ('NEW', 'AWAITING_RETURN'))
            and (py.payment_method <> 'COD' or exists (select 1 from commerce.cod_reconciliation r where r.order_id = py.order_id))""";

    private PayoutEligibility() {
    }
}
