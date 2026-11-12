package com.nexus.backend.task.controller;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.task.dto.ReassignTaskRequest;
import com.nexus.backend.task.dto.RevokeTaskRequest;
import com.nexus.backend.task.dto.StaffTaskResponse;
import com.nexus.backend.task.service.StaffTaskService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Admin thu hồi / giao lại task (S-03, AC-09): /api/v1/admin/tasks, chỉ ADMIN (SecurityConfig) + TASK.REASSIGN. */
@RestController
@RequestMapping("/api/v1/admin/tasks")
@PreAuthorize("hasAuthority('TASK.REASSIGN')")
@Tag(name = "Admin Tasks", description = "Thu hồi và giao lại task của Staff")
public class AdminTaskController {

    private final StaffTaskService staffTaskService;

    public AdminTaskController(StaffTaskService staffTaskService) {
        this.staffTaskService = staffTaskService;
    }

    @Operation(summary = "Thu hồi task IN_PROGRESS về OPEN; reason bắt buộc (thiếu 400), task không IN_PROGRESS 409")
    @PostMapping("/{taskId}/revoke")
    public StaffTaskResponse revoke(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String taskId,
                                    @RequestBody(required = false) RevokeTaskRequest body) {
        return StaffTaskResponse.of(staffTaskService.revoke(StaffTaskController.parseTaskId(taskId), user.userId(),
                body == null ? null : body.reason()));
    }

    @Operation(summary = "Giao task cho Staff thuộc nhóm của hàng; người nhận sai nhóm hoặc là Admin 422, task đã đóng 409")
    @PostMapping("/{taskId}/reassign")
    public StaffTaskResponse reassign(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String taskId,
                                      @RequestBody(required = false) ReassignTaskRequest body) {
        Long assignee = body == null ? null : PublicId.parse(PublicId.USER, body.assigneeId());
        if (assignee == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "assignee_id is required");
        }
        return StaffTaskResponse.of(staffTaskService.reassign(StaffTaskController.parseTaskId(taskId), user.userId(),
                assignee, body.reason()));
    }
}
