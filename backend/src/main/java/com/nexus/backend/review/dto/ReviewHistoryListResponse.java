package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import java.util.List;

/** GET /api/v1/staff/review/history — hồ sơ chính người gọi đã quyết định, mới nhất trước. */
public record ReviewHistoryListResponse(
        @JsonProperty("data") List<ReviewHistoryItemResponse> data,
        @JsonProperty("pagination") PaginationResponse pagination) {
}
