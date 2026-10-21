package com.nexus.backend.autobid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

/** Body của PUT /auto-bids/{auction_id} (khớp type AutoBidResponse trong frontend/src/types/autoBid.ts). */
public record AutoBidResponse(
        @JsonProperty("message") String message,
        @JsonProperty("auto_bid_id") String autoBidId,
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("max_bid_amount") BigDecimal maxBidAmount,
        @JsonProperty("bid_increment") BigDecimal bidIncrement,
        @JsonProperty("status") String status) {
}
