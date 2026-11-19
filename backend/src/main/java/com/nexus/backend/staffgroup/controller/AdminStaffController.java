package com.nexus.backend.staffgroup.controller;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffgroup.dto.StaffCountSummaryResponse;
import com.nexus.backend.staffgroup.dto.StaffGroupsRequest;
import com.nexus.backend.staffgroup.dto.StaffGroupsResponse;
import com.nexus.backend.staffgroup.dto.StaffListResponse;
import com.nexus.backend.staffgroup.dto.StaffLockRequest;
import com.nexus.backend.staffgroup.dto.StaffLockResponse;
import com.nexus.backend.staffgroup.service.StaffGroupService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/admin/staff — /admin/** chỉ ADMIN (SecurityConfig), thêm quyền STAFF_GROUP.MANAGE. */
@RestController
@RequestMapping("/api/v1/admin/staff")
@PreAuthorize("hasAuthority('STAFF_GROUP.MANAGE')")
@Tag(name = "Admin Staff", description = "Quản lý nhóm của tài khoản Staff")
public class AdminStaffController {

    private final StaffGroupService staffGroupService;

    public AdminStaffController(StaffGroupService staffGroupService) {
        this.staffGroupService = staffGroupService;
    }

    @Operation(summary = "Danh sách tài khoản STAFF, lọc theo nhóm và từ khoá (tên đăng nhập, email, họ tên); page bắt đầu từ 1")
    @GetMapping
    public StaffListResponse list(
            @RequestParam(required = false) String group,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return staffGroupService.list(group, keyword, page, size);
    }

    @Operation(summary = "Số Staff: tổng, đang hoạt động, đang bị khoá và theo từng nhóm")
    @GetMapping("/summary")
    public StaffCountSummaryResponse summary() {
        return staffGroupService.summary();
    }

    @Operation(summary = "Khoá / mở khoá tài khoản Staff; khoá thì mọi task đang giữ về OPEN ngay (BR-TASK-07), có audit kèm lý do")
    @PutMapping("/{userId}/lock")
    public StaffLockResponse setLocked(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable String userId,
            @RequestBody(required = false) StaffLockRequest body) {
        Long id = PublicId.parse(PublicId.USER, userId);
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, StaffGroupService.NOT_STAFF);
        }
        return staffGroupService.setLocked(user.userId(), id, body == null ? null : body.locked(),
                body == null ? null : body.reason());
    }

    @Operation(summary = "Thay toàn bộ nhóm của Staff; có hiệu lực khi token được cấp lại (tối đa 15 phút)")
    @PutMapping("/{userId}/groups")
    public StaffGroupsResponse setGroups(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable String userId,
            @RequestBody StaffGroupsRequest body) {
        Long id = PublicId.parse(PublicId.USER, userId);
        if (id == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "User not found or not a STAFF");
        }
        return staffGroupService.setGroups(user.userId(), id, body.staffGroups());
    }
}
