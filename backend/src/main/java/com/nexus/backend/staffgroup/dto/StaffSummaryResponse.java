package com.nexus.backend.staffgroup.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.List;

/** Một dòng của GET /api/v1/admin/staff. */
public record StaffSummaryResponse(
        @JsonProperty("user_id") String userId,
        @JsonProperty("user_name") String userName,
        @JsonProperty("user_mail") String userMail,
        @JsonProperty("full_name") String fullName,
        @JsonProperty("staff_groups") List<String> staffGroups,
        @JsonProperty("is_locked") boolean locked,
        @JsonProperty("created_at") Instant createdAt) {
}
