package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;

/** Body của GET /auction/auction_detail/{auctionId} — phía người mua (khớp AuctionDetail trong frontend/src/types/auction.ts). */
public record AuctionDetailResponse(
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("product_id") String productId,
        @JsonProperty("seller_id") String sellerId,
        @JsonProperty("starting_price") BigDecimal startingPrice,
        @JsonProperty("current_price") BigDecimal currentPrice,
        @JsonProperty("bid_increment") BigDecimal bidIncrement,
        @JsonProperty("status") String status,
        @JsonProperty("start_time") Instant startTime,
        @JsonProperty("end_time") Instant endTime,
        @JsonProperty("lot_number") String lotNumber,
        @JsonProperty("auction_name") String auctionName,
        @JsonProperty("vault_location") String vaultLocation,
        @JsonProperty("extended_minutes") int extendedMinutes) {
}
