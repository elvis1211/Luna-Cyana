package com.nexus.backend.task.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Body của POST /api/v1/admin/tasks/{taskId}/reassign: {"assignee_id": "USR-012", "reason": "..."}. */
public record ReassignTaskRequest(
        @JsonProperty("assignee_id") String assigneeId,
        @JsonProperty("reason") String reason) {
}
