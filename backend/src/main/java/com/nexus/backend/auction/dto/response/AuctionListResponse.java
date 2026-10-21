package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/** Body của GET /auction/auction_list. */
public record AuctionListResponse(
        @JsonProperty("items") List<AuctionListItemResponse> items,
        @JsonProperty("page") int page,
        @JsonProperty("page_size") int pageSize,
        @JsonProperty("total") long total) {
}
