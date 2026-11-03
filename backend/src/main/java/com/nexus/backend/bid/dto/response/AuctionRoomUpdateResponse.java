package com.nexus.backend.bid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.auction.dto.response.AuctionDetailResponse;

/** Dữ liệu của event "update" trên GET /bids/room/{auction_id}/stream; version tăng dần để FE bỏ qua dữ liệu cũ. */
public record AuctionRoomUpdateResponse(
        @JsonProperty("version") long version,
        @JsonProperty("auction") AuctionDetailResponse auction,
        @JsonProperty("bids") AuctionBidsResponse bids,
        @JsonProperty("next_minimum") NextMinimumBidResponse nextMinimum) {
}
