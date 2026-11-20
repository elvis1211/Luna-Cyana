package com.nexus.backend.order.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

/** Một dòng hàng của đơn. auction_id có khi dòng đến từ phiên đấu giá (kể cả Mua ngay). */
public record OrderItemResponse(
        @JsonProperty("product_id") String productId,
        @JsonProperty("product_name") String productName,
        @JsonProperty("quantity") int quantity,
        @JsonProperty("unit_price") BigDecimal unitPrice,
        @JsonProperty("line_total") BigDecimal lineTotal,
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("source_type") String sourceType) {
}
