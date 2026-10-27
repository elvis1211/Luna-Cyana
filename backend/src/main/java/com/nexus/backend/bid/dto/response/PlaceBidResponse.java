package com.nexus.backend.bid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;

/** Body của POST /bids/place-bid (khớp type PlaceBidResponse trong frontend/src/types/bid.ts). */
public record PlaceBidResponse(
        @JsonProperty("message") String message,
        @JsonProperty("bid_id") String bidId,
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("bid_amount") BigDecimal bidAmount,
        @JsonProperty("current_price") BigDecimal currentPrice,
        @JsonProperty("is_leading") boolean leading,
        @JsonProperty("next_minimum_bid") BigDecimal nextMinimumBid,
        @JsonProperty("auction_end_time") Instant auctionEndTime,
        @JsonProperty("extended") boolean extended) {
}
