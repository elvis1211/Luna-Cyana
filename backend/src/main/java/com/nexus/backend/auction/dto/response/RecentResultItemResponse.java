package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;

/** Một lot đã bán trên khối "Recently Realized Sales" của trang chủ Buyer. */
public record RecentResultItemResponse(
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("product_id") String productId,
        @JsonProperty("lot_number") String lotNumber,
        @JsonProperty("product_name") String productName,
        @JsonProperty("category_name") String categoryName,
        @JsonProperty("description") String description,
        @JsonProperty("image_url") String imageUrl,
        @JsonProperty("hammer_price") BigDecimal hammerPrice,
        @JsonProperty("sold_at") Instant soldAt) {
}
