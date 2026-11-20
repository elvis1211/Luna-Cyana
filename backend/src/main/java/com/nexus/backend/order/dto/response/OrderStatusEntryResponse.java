package com.nexus.backend.order.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.OffsetDateTime;

public record OrderStatusEntryResponse(
        @JsonProperty("status") String status,
        @JsonProperty("changed_at") OffsetDateTime changedAt) {
}
