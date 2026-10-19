package com.nexus.backend.bid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import java.util.List;

/** Body của GET /bids/me. */
public record MyBidsResponse(
        @JsonProperty("data") List<MyBidResponse> data,
        @JsonProperty("pagination") PaginationResponse pagination) {
}
