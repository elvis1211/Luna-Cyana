package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Body của GET /auction/auction_tabs (khớp AuctionTabCounts trong frontend/src/types/liveAuction.ts). */
public record AuctionTabCountsResponse(
        @JsonProperty("live_now") long liveNow,
        @JsonProperty("ending_soon") long endingSoon,
        @JsonProperty("upcoming") long upcoming,
        @JsonProperty("most_popular") long mostPopular,
        @JsonProperty("ended") long ended) {
}
