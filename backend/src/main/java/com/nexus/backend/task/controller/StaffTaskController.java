package com.nexus.backend.task.controller;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.security.StaffScope;
import com.nexus.backend.task.dto.ClaimNextRequest;
import com.nexus.backend.task.dto.StaffTaskListResponse;
import com.nexus.backend.task.dto.StaffTaskResponse;
import com.nexus.backend.task.dto.TaskSummaryResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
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

/**
 * Hàng đợi task của Staff (S-03, SCRUM-515): /api/v1/staff/tasks. /staff/** cho STAFF và ADMIN (SecurityConfig);
 * Admin có TASK.CLAIM qua role nhưng service vẫn trả 403 khi Admin claim.
 */
@RestController
@RequestMapping("/api/v1/staff/tasks")
@Tag(name = "Staff Tasks", description = "Hàng đợi task của Staff: nhận, trả lại")
public class StaffTaskController {

    private final StaffTaskService staffTaskService;

    public StaffTaskController(StaffTaskService staffTaskService) {
        this.staffTaskService = staffTaskService;
    }

    @Operation(summary = "Danh sách task: hạn SLA gần nhất trước, bằng nhau thì cũ hơn trước",
            description = "scope: UNCLAIMED (Chưa ai nhận), MINE (Của tôi), COLLEAGUES (Của đồng nghiệp, chỉ đọc), ALL (Tất cả). "
                    + "Không truyền scope: task OPEN của nhóm mình + task của mình. Admin: mọi hàng.")
    @GetMapping
    @PreAuthorize("hasAuthority('TASK.VIEW')")
    public StaffTaskListResponse list(@AuthenticationPrincipal AuthenticatedUser user,
                                      @RequestParam(required = false) String queue,
                                      @RequestParam(required = false) String status,
                                      @RequestParam(required = false) String scope,
                                      @RequestParam(required = false) Integer page,
                                      @RequestParam(required = false) Integer size) {
        var result = staffTaskService.list(user.userId(), allScope(), queue, status, scope, page, size);
        return StaffTaskListResponse.of(result, staffTaskService.extras(result));
    }

    @Operation(summary = "Task IN_PROGRESS của chính mình, cũ nhất trước")
    @GetMapping("/mine")
    @PreAuthorize("hasAuthority('TASK.VIEW')")
    public StaffTaskListResponse mine(@AuthenticationPrincipal AuthenticatedUser user,
                                      @RequestParam(required = false) Integer page,
                                      @RequestParam(required = false) Integer size) {
        var result = staffTaskService.mine(user.userId(), page, size);
        return StaffTaskListResponse.of(result, staffTaskService.extras(result));
    }

    @Operation(summary = "Số task OPEN / IN_PROGRESS / của mình theo từng hàng được xem")
    @GetMapping("/summary")
    @PreAuthorize("hasAuthority('TASK.VIEW')")
    public TaskSummaryResponse summary(@AuthenticationPrincipal AuthenticatedUser user) {
        return TaskSummaryResponse.of(staffTaskService.summary(user.userId(), allScope()));
    }

    @Operation(summary = "Nhận task OPEN cũ nhất của hàng (FIFO). Khác nhóm 403, hàng trống 404")
    @PostMapping("/claim-next")
    @PreAuthorize("hasAuthority('TASK.CLAIM')")
    public StaffTaskResponse claimNext(@AuthenticationPrincipal AuthenticatedUser user,
                                       @RequestBody(required = false) ClaimNextRequest body) {
        return StaffTaskResponse.of(staffTaskService.claimNext(body == null ? null : body.queue(), user.userId()));
    }

    @Operation(summary = "Nhận một task cụ thể. Task không còn OPEN 409, khác nhóm 403")
    @PostMapping("/{taskId}/claim")
    @PreAuthorize("hasAuthority('TASK.CLAIM')")
    public StaffTaskResponse claim(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String taskId) {
        return StaffTaskResponse.of(staffTaskService.claim(parseTaskId(taskId), user.userId()));
    }

    @Operation(summary = "Trả task về OPEN. Không phải người giữ 403, lease đã hết 409")
    @PostMapping("/{taskId}/release")
    @PreAuthorize("hasAuthority('TASK.CLAIM')")
    public StaffTaskResponse release(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String taskId) {
        return StaffTaskResponse.of(staffTaskService.release(parseTaskId(taskId), user.userId()));
    }

    /** TASK.VIEW phạm vi ALL (Admin) thì thấy toàn hệ thống. */
    private static boolean allScope() {
        return StaffScope.hasAllScope(SecurityContextHolder.getContext().getAuthentication(),
                StaffTaskService.PERMISSION_VIEW);
    }

    static Long parseTaskId(String raw) {
        Long id = com.nexus.backend.common.util.PublicId.parse(StaffTaskService.TASK_PREFIX, raw);
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, StaffTaskService.TASK_NOT_FOUND);
        }
        return id;
    }
}
