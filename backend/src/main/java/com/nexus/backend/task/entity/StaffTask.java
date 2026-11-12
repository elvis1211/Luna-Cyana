package com.nexus.backend.task.entity;

import java.time.OffsetDateTime;

/**
 * Một dòng ops.staff_task (V25). Đọc/ghi bằng SQL trong {@code StaffTaskRepository} vì claim cần
 * UPDATE ... WHERE status='OPEN' và FOR UPDATE SKIP LOCKED trong một câu lệnh.
 */
public record StaffTask(
        Long taskId,
        String queue,
        String taskType,
        String refType,
        Long refId,
        String status,
        Long assigneeId,
        OffsetDateTime claimedAt,
        OffsetDateTime leaseExpiresAt,
        OffsetDateTime slaDueAt,
        OffsetDateTime createdAt,
        OffsetDateTime closedAt,
        String result) {

    public static final String OPEN = "OPEN";
    public static final String IN_PROGRESS = "IN_PROGRESS";
    public static final String DONE = "DONE";
    public static final String CANCELLED = "CANCELLED";
}
