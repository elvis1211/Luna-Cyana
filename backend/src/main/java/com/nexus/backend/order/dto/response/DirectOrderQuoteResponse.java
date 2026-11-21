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
        @JsonProperty("available_quantity") long availableQuantity) {
}
