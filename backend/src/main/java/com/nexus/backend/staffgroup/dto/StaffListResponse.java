package com.nexus.backend.staffgroup.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import java.util.List;

public record StaffListResponse(
        @JsonProperty("data") List<StaffSummaryResponse> data,
        @JsonProperty("pagination") PaginationResponse pagination) {
}
