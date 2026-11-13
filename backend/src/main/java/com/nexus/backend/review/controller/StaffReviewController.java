package com.nexus.backend.review.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.security.StaffScope;
import com.nexus.backend.review.dto.ReviewQueueListResponse;
import com.nexus.backend.review.dto.ReviewRequestDetailResponse;
import com.nexus.backend.review.service.StaffReviewService;
import com.nexus.backend.task.service.StaffTaskService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Kiểm duyệt sản phẩm của Staff REVIEW (S-05): hàng đợi hồ sơ và chi tiết hồ sơ do Seller nộp (S-04b).
 * /staff/** chỉ cho STAFF và ADMIN (SecurityConfig). Nhận / trả task dùng StaffTaskController (/staff/tasks/{id}/claim).
 */
@RestController
@RequestMapping("/api/v1/staff")
@Tag(name = "Staff Review", description = "Hàng đợi và chi tiết hồ sơ kiểm duyệt sản phẩm")
public class StaffReviewController {

    private final StaffReviewService reviewService;

    public StaffReviewController(StaffReviewService reviewService) {
        this.reviewService = reviewService;
    }

    @Operation(summary = "Hàng đợi REVIEW: OPEN = hồ sơ chờ nhận, IN_PROGRESS = hồ sơ mình đang giữ; cũ nhất trước")
    @GetMapping("/queues/REVIEW/tasks")
    @PreAuthorize("hasAuthority('TASK.VIEW')")
    public ReviewQueueListResponse queue(@AuthenticationPrincipal AuthenticatedUser user,
                                         @RequestParam(defaultValue = "OPEN") String status,
                                         @RequestParam(required = false) String keyword,
                                         @RequestParam(name = "inventory_type", required = false) String inventoryType,
                                         @RequestParam(name = "request_type", required = false) String requestType,
                                         @RequestParam(required = false) Integer page,
                                         @RequestParam(required = false) Integer size) {
        return reviewService.listQueue(user.userId(), allScope(), status, keyword, inventoryType, requestType, page,
                size);
    }

    @Operation(summary = "Chi tiết hồ sơ (REV-xxx): bản gửi duyệt, bản đang áp dụng, người bán, các lượt gửi")
    @GetMapping("/review/requests/{requestId}")
    @PreAuthorize("hasAuthority('TASK.VIEW')")
    public ReviewRequestDetailResponse detail(@AuthenticationPrincipal AuthenticatedUser user,
                                              @PathVariable String requestId) {
        return reviewService.detail(user.userId(), allScope(), requestId);
    }

    private static boolean allScope() {
        return StaffScope.hasAllScope(SecurityContextHolder.getContext().getAuthentication(),
                StaffTaskService.PERMISSION_VIEW);
    }
}
