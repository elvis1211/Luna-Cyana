package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import java.util.List;

/** GET /api/v1/staff/queues/REVIEW/tasks — một trang hồ sơ kèm phân trang, cũ nhất trước (FIFO). */
public record ReviewQueueListResponse(
        @JsonProperty("data") List<ReviewQueueTaskResponse> data,
        @JsonProperty("pagination") PaginationResponse pagination) {
}
