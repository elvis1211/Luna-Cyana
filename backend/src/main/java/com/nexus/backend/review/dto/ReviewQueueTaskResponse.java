package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.OffsetDateTime;

/**
 * Một dòng của GET /api/v1/staff/queues/REVIEW/tasks: task nằm phẳng + khối review (khớp
 * ReviewQueueTask extends StaffTask của FE nên phải phẳng, không lồng task con).
 */
public record ReviewQueueTaskResponse(
        @JsonProperty("task_id") String taskId,
        @JsonProperty("task_type") String taskType,
        @JsonProperty("ref_id") String refId,
        @JsonProperty("queue") String queue,
        @JsonProperty("status") String status,
        @JsonProperty("assignee_id") Long assigneeId,
        @JsonProperty("assignee_name") String assigneeName,
        @JsonProperty("claimed_at") OffsetDateTime claimedAt,
        @JsonProperty("lease_expires_at") OffsetDateTime leaseExpiresAt,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("review") ReviewRequestSummaryResponse review) {
}
