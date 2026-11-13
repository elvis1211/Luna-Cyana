package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.OffsetDateTime;

/**
 * Task của hàng REVIEW trong giao diện kiểm duyệt (khớp type StaffTask của FE, types/reviewTask.ts).
 * ref_id là mã hồ sơ REV-xxx; assignee_id là user_id gốc (FE so String(assignee_id) === String(user.user_id)).
 */
public record ReviewTaskViewResponse(
        @JsonProperty("task_id") String taskId,
        @JsonProperty("task_type") String taskType,
        @JsonProperty("ref_id") String refId,
        @JsonProperty("queue") String queue,
        @JsonProperty("status") String status,
        @JsonProperty("assignee_id") Long assigneeId,
        @JsonProperty("assignee_name") String assigneeName,
        @JsonProperty("claimed_at") OffsetDateTime claimedAt,
        @JsonProperty("lease_expires_at") OffsetDateTime leaseExpiresAt,
        @JsonProperty("created_at") OffsetDateTime createdAt) {

    static ReviewTaskViewResponse of(String taskId, String taskType, String refId, String queue, String status,
                                     Long assigneeId, String assigneeName, OffsetDateTime claimedAt,
                                     OffsetDateTime leaseExpiresAt, OffsetDateTime createdAt) {
        return new ReviewTaskViewResponse(taskId, taskType, refId, queue, status, assigneeId, assigneeName,
                claimedAt, leaseExpiresAt, createdAt);
    }
}
