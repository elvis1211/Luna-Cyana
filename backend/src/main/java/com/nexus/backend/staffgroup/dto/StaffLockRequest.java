package com.nexus.backend.staffgroup.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Body của PUT /api/v1/admin/staff/{userId}/lock. locked bắt buộc (thiếu => 400); reason ghi vào audit. */
public record StaffLockRequest(
        @JsonProperty("locked") Boolean locked,
        @JsonProperty("reason") String reason) {
}
