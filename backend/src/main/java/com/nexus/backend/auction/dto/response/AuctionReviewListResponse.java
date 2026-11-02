package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import java.util.List;

public record AuctionReviewListResponse(
        @JsonProperty("data") List<AuctionReviewResponse> data,
        @JsonProperty("pagination") PaginationResponse pagination) {
}
