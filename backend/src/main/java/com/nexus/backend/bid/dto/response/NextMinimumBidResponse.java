package com.nexus.backend.bid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Body của GET /bids/next-minimum (khớp type NextMinimumBid trong frontend/src/types/bid.ts). */
public record NextMinimumBidResponse(
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("current_price") BigDecimal currentPrice,
        @JsonProperty("bid_increment") BigDecimal bidIncrement,
        @JsonProperty("next_minimum_bid") BigDecimal nextMinimumBid,
        @JsonProperty("suggested_bids") List<BigDecimal> suggestedBids,
        @JsonProperty("auction_end_time") Instant auctionEndTime) {
}
