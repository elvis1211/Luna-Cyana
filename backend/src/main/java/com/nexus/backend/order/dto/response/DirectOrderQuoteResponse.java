package com.nexus.backend.order.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

/** Báo giá đặt mua: total = subtotal + shipping_fee. Phí sàn tính cho Seller nên không cộng vào tổng Buyer trả. */
public record DirectOrderQuoteResponse(
        @JsonProperty("product_id") String productId,
        @JsonProperty("quantity") int quantity,
        @JsonProperty("unit_price") BigDecimal unitPrice,
        @JsonProperty("subtotal_amount") BigDecimal subtotalAmount,
        @JsonProperty("shipping_fee") BigDecimal shippingFee,
        @JsonProperty("total_amount") BigDecimal totalAmount,
        @JsonProperty("available_quantity") long availableQuantity,
        /** Nợ phí ship hoàn từ lần từ chối nhận COD trước, cộng vào tổng lần này (BR-COD-01); 0 nếu không có */
        @JsonProperty("outstanding_debt") BigDecimal outstandingDebt) {

    public DirectOrderQuoteResponse(String productId, int quantity, BigDecimal unitPrice, BigDecimal subtotalAmount,
                                    BigDecimal shippingFee, BigDecimal totalAmount, long availableQuantity) {
        this(productId, quantity, unitPrice, subtotalAmount, shippingFee, totalAmount, availableQuantity, BigDecimal.ZERO);
    }
}
