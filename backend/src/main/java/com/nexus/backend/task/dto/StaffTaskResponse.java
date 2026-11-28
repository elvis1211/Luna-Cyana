package com.nexus.backend.task.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.time.OffsetDateTime;

/**
 * Một task trong hàng đợi Staff. Thời gian UTC; lease_expires_at null nếu chưa nhận hoặc hàng không có lease.
 * consignment_id (SCRUM-552): mã hồ sơ ký gửi (CSG-xxx) khi task tham chiếu ký gửi (ref_type CONSIGNMENT),
 * để FE mở thẳng trang thẩm định sau khi nhận task; null với các loại task khác.
 */
public record StaffTaskResponse(
        @JsonProperty("task_id") String taskId,
        @JsonProperty("queue") String queue,
        @JsonProperty("task_type") String taskType,
        @JsonProperty("ref_type") String refType,
        @JsonProperty("ref_id") Long refId,
        @JsonProperty("consignment_id") String consignmentId,
        @JsonProperty("status") String status,
        @JsonProperty("assignee_id") String assigneeId,
        @JsonProperty("claimed_at") OffsetDateTime claimedAt,
        @JsonProperty("lease_expires_at") OffsetDateTime leaseExpiresAt,
        @JsonProperty("sla_due_at") OffsetDateTime slaDueAt,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("closed_at") OffsetDateTime closedAt,
        @JsonProperty("result") String result,
        /** Tên người đang giữ (họ tên, chưa có thì user_name); chỉ có ở danh sách task */
        @JsonProperty("assignee_name") String assigneeName,
        /** Lần thao tác nghiệp vụ gần nhất (mốc cảnh báo 24 giờ im lặng); chỉ có ở danh sách task */
        @JsonProperty("last_activity_at") OffsetDateTime lastActivityAt) {

    /** ref_type của task gắn với hồ sơ ký gửi */
    public static final String CONSIGNMENT_REF_TYPE = "CONSIGNMENT";

    public static StaffTaskResponse of(StaffTask t) {
        return of(t, null);
    }

    public static StaffTaskResponse of(StaffTask t, StaffTaskService.TaskExtra extra) {
        return new StaffTaskResponse(StaffTaskService.publicId(t.taskId()), t.queue(), t.taskType(), t.refType(),
                t.refId(), consignmentId(t), t.status(), PublicId.format(PublicId.USER, t.assigneeId()), t.claimedAt(),
                t.leaseExpiresAt(), t.slaDueAt(), t.createdAt(), t.closedAt(), t.result(),
                extra == null ? null : extra.assigneeName(), extra == null ? null : extra.lastActivityAt());
    }

    static String consignmentId(StaffTask t) {
        return CONSIGNMENT_REF_TYPE.equals(t.refType()) ? PublicId.format(PublicId.CONSIGNMENT, t.refId()) : null;
    }
}
