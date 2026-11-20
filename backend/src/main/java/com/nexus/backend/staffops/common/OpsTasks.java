package com.nexus.backend.staffops.common;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.time.Duration;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nối nghiệp vụ của các nhóm Staff với hàng đợi task (SCRUM-553) mà không sửa StaffTaskService:
 * mở task kèm SLA, tìm task của một hồ sơ, bắt buộc người gọi đang giữ task trước khi quyết định.
 */
@Component
public class OpsTasks {

    private final StaffTaskService tasks;
    private final JdbcTemplate jdbc;

    public OpsTasks(StaffTaskService tasks, OpsJdbc opsJdbc) {
        this.tasks = tasks;
        this.jdbc = opsJdbc.template();
    }

    /** Mở task (hoặc lấy task đang mở của cùng hồ sơ) và đặt SLA nếu chưa có */
    @Transactional(propagation = Propagation.MANDATORY)
    public StaffTask open(String taskType, String refType, long refId, Duration sla) {
        StaffTask task = tasks.open(taskType, refType, refId);
        if (sla != null) {
            jdbc.update("update ops.staff_task set sla_due_at = created_at + ? * interval '1 second' where task_id = ? and sla_due_at is null",
                    sla.toSeconds(), task.taskId());
        }
        return task;
    }

    /** Task đang mở / đang xử lý của hồ sơ; null nếu không có */
    public Long activeTaskId(String taskType, String refType, long refId) {
        List<Long> ids = jdbc.queryForList("""
                select task_id from ops.staff_task where task_type = ? and ref_type = ? and ref_id = ?
                  and status in ('OPEN', 'IN_PROGRESS') order by task_id desc limit 1""", Long.class, taskType, refType, refId);
        return ids.isEmpty() ? null : ids.get(0);
    }

    /**
     * Gọi ĐẦU TIÊN trong API quyết định (Sprint 5 mục 6): người gọi phải đang giữ task của hồ sơ.
     *
     * @return task_id đang giữ
     * @throws ApiException 409 nếu chưa nhận task hoặc task của người khác
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public long requireHeld(String taskType, String refType, long refId, long userId) {
        Long taskId = activeTaskId(taskType, refType, refId);
        if (taskId == null) {
            throw new ApiException(HttpStatus.CONFLICT, "Claim the task before deciding");
        }
        tasks.requireLease(taskId, userId);
        return taskId;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void complete(long taskId, long userId, String result) {
        tasks.complete(taskId, userId, result);
    }

    /** Huỷ task còn mở của hồ sơ (vd. seller rút ký gửi) */
    @Transactional(propagation = Propagation.MANDATORY)
    public void cancelActive(String refType, long refId, String result) {
        jdbc.update("""
                update ops.staff_task set status = 'CANCELLED', closed_at = now(), result = ?,
                       assignee_id = null, lease_expires_at = null
                where ref_type = ? and ref_id = ? and status in ('OPEN', 'IN_PROGRESS')""", result, refType, refId);
    }
}
