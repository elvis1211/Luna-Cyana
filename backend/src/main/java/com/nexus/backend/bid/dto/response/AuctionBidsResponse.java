package com.nexus.backend.bid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Body của GET /bids/?auction_id= (khớp type AuctionBidsResponse trong frontend/src/types/bid.ts). */
public record AuctionBidsResponse(
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("total_bids") long totalBids,
        @JsonProperty("data") List<Item> data,
        @JsonProperty("pagination") PaginationResponse pagination) {

    /** Một dòng bid log — status: LEADING | OUTBID. */
    public record Item(
            @JsonProperty("bid_id") String bidId,
            @JsonProperty("bidder_alias") String bidderAlias,
            @JsonProperty("bid_amount") BigDecimal bidAmount,
            @JsonProperty("bid_time") Instant bidTime,
            @JsonProperty("status") String status,
            @JsonProperty("is_mine") boolean mine,
            @JsonProperty("is_auto_bid") boolean autoBid) {
    }
}
