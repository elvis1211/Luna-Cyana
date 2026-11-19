package com.nexus.backend.staffgroup.controller;

import com.nexus.backend.staffgroup.dto.StaffGroupPolicyListResponse;
import com.nexus.backend.staffgroup.service.StaffGroupService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Endpoint: /api/v1/admin/staff-groups — /admin/** chỉ ADMIN (SecurityConfig), thêm quyền STAFF_GROUP.MANAGE.
 * Chỉ đọc; PUT .../policy chưa làm (chờ BA).
 */
@RestController
@RequestMapping("/api/v1/admin/staff-groups")
@PreAuthorize("hasAuthority('STAFF_GROUP.MANAGE')")
@Tag(name = "Admin Staff Groups", description = "Ma trận quyền của các nhóm Staff")
public class AdminStaffGroupController {

    private final StaffGroupService staffGroupService;

    public AdminStaffGroupController(StaffGroupService staffGroupService) {
        this.staffGroupService = staffGroupService;
    }

    @Operation(summary = "Danh sách nhóm Staff kèm số thành viên, quyền và phạm vi (ASSIGNED/ALL) đang gán")
    @GetMapping
    public StaffGroupPolicyListResponse list() {
        return staffGroupService.groupPolicies();
    }
}
