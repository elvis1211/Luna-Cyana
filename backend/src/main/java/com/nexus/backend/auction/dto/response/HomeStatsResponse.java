package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

/** Body của GET /auction/home_stats — thanh thống kê cuối trang chủ Buyer. */
public record HomeStatsResponse(
        @JsonProperty("lifetime_sales_volume") BigDecimal lifetimeSalesVolume,
        @JsonProperty("realized_lots") long realizedLots,
        @JsonProperty("collectors") long collectors) {
}
