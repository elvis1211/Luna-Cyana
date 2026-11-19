package com.nexus.backend.review.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.security.StaffScope;
import com.nexus.backend.review.dto.ReviewQueueListResponse;
import com.nexus.backend.review.dto.ReviewHistoryListResponse;
import com.nexus.backend.review.dto.RejectRequest;
import com.nexus.backend.review.dto.ReviewRequestDetailResponse;
import com.nexus.backend.review.service.StaffReviewService;
import com.nexus.backend.staff.product.service.StaffProductReviewService;
import com.nexus.backend.task.service.StaffTaskService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.OffsetDateTime;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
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
    private final StaffProductReviewService decisions;

    public StaffReviewController(StaffReviewService reviewService, StaffProductReviewService decisions) {
        this.reviewService = reviewService;
        this.decisions = decisions;
    }

    @Operation(summary = "Lịch sử quyết định của chính người gọi, mới nhất trước; page bắt đầu từ 1")
    @GetMapping("/review/history")
    @PreAuthorize("hasAuthority('PRODUCT.REVIEW')")
    public ReviewHistoryListResponse history(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(name = "decided_from", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime decidedFrom,
            @RequestParam(name = "decided_to", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime decidedTo,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String result,
            @RequestParam(name = "request_type", required = false) String requestType,
            @RequestParam(name = "inventory_type", required = false) String inventoryType,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        boolean adminScope = authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()))
                && StaffScope.hasAllScope(authentication, "PRODUCT.REVIEW");
        return reviewService.listHistory(user.userId(), adminScope, decidedFrom, decidedTo, keyword, result,
                requestType, inventoryType, page, size);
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

    @PostMapping("/review/requests/{requestId}/approve")
    @PreAuthorize("hasAuthority('PRODUCT.APPROVE')")
    @Transactional
    public ReviewRequestDetailResponse approve(@AuthenticationPrincipal AuthenticatedUser user,
                                               @PathVariable String requestId) {
        return decide(user.userId(), requestId, true, null);
    }

    @PostMapping("/review/requests/{requestId}/reject")
    @PreAuthorize("hasAuthority('PRODUCT.REJECT')")
    @Transactional
    public ReviewRequestDetailResponse reject(@AuthenticationPrincipal AuthenticatedUser user,
                                              @PathVariable String requestId,
                                              @RequestBody(required = false) RejectRequest request) {
        return decide(user.userId(), requestId, false, request == null ? null : request.reason());
    }

    private ReviewRequestDetailResponse decide(long actorId, String requestId, boolean approve, String reason) {
        var row = reviewService.request(actorId, allScope(), requestId);
        decisions.decideRequest(actorId, row.productId(), row.taskId(), approve, reason);
        return reviewService.detail(actorId, allScope(), requestId);
    }

    private static boolean allScope() {
        return StaffScope.hasAllScope(SecurityContextHolder.getContext().getAuthentication(),
                StaffTaskService.PERMISSION_VIEW);
    }
}
