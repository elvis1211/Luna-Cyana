package com.nexus.backend.task.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Body của POST /api/v1/admin/tasks/{taskId}/revoke: {"reason": "..."} (bắt buộc). */
public record RevokeTaskRequest(@JsonProperty("reason") String reason) {
}
