package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/** Body của GET /auction/recent_results. */
public record RecentResultsResponse(
        @JsonProperty("items") List<RecentResultItemResponse> items) {
}
