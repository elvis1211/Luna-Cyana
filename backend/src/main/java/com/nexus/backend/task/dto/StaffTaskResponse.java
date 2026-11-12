package com.nexus.backend.task.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.time.OffsetDateTime;

/** Một task trong hàng đợi Staff. Thời gian UTC; lease_expires_at null nếu chưa nhận hoặc hàng không có lease. */
public record StaffTaskResponse(
        @JsonProperty("task_id") String taskId,
        @JsonProperty("queue") String queue,
        @JsonProperty("task_type") String taskType,
        @JsonProperty("ref_type") String refType,
        @JsonProperty("ref_id") Long refId,
        @JsonProperty("status") String status,
        @JsonProperty("assignee_id") String assigneeId,
        @JsonProperty("claimed_at") OffsetDateTime claimedAt,
        @JsonProperty("lease_expires_at") OffsetDateTime leaseExpiresAt,
        @JsonProperty("sla_due_at") OffsetDateTime slaDueAt,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("closed_at") OffsetDateTime closedAt,
        @JsonProperty("result") String result) {

    public static StaffTaskResponse of(StaffTask t) {
        return new StaffTaskResponse(StaffTaskService.publicId(t.taskId()), t.queue(), t.taskType(), t.refType(),
                t.refId(), t.status(), PublicId.format(PublicId.USER, t.assigneeId()), t.claimedAt(),
                t.leaseExpiresAt(), t.slaDueAt(), t.createdAt(), t.closedAt(), t.result());
    }
}
