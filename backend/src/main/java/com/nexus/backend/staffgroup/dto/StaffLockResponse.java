package com.nexus.backend.staffgroup.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Kết quả PUT /api/v1/admin/staff/{userId}/lock. released_tasks: số task IN_PROGRESS vừa thu hồi về OPEN. */
public record StaffLockResponse(
        @JsonProperty("user_id") String userId,
        @JsonProperty("is_locked") boolean locked,
        @JsonProperty("released_tasks") int releasedTasks) {
}
