package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

/**
 * Body của GET /auction/auction_price_range: phạm vi giá hiện tại của các lot khớp bộ lọc,
 * dùng làm cận cho bộ lọc giá (Custom range). min/max = null khi không có lot nào.
 */
public record AuctionPriceRangeResponse(
        @JsonProperty("min_price") BigDecimal minPrice,
        @JsonProperty("max_price") BigDecimal maxPrice,
        @JsonProperty("total") long total) {
}
