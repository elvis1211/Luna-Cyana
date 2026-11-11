package com.nexus.backend.audit.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.response.PaginationResponse;
import java.util.List;

public record AuditLogListResponse(
        @JsonProperty("data") List<AuditLogResponse> data,
        @JsonProperty("pagination") PaginationResponse pagination) {
}
