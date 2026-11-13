package com.nexus.backend.staff.product.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.staff.product.service.StaffProductReviewService;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/staff/products/{productId}")
public class StaffProductReviewController {
    private final StaffProductReviewService service;

    public StaffProductReviewController(StaffProductReviewService service) {
        this.service = service;
    }

    @GetMapping("/review")
    @PreAuthorize("hasAuthority('PRODUCT.REVIEW')")
    public Map<String, Object> review(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String productId) {
        return service.getForReview(user.userId(), productId);
    }

    @PostMapping("/approve")
    @PreAuthorize("hasAuthority('PRODUCT.APPROVE')")
    public Map<String, Object> approve(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String productId) {
        return service.approve(user.userId(), productId);
    }

    @PostMapping("/reject")
    @PreAuthorize("hasAuthority('PRODUCT.REJECT')")
    public Map<String, Object> reject(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String productId,
                                      @RequestBody(required = false) RejectRequest request) {
        return service.reject(user.userId(), productId, request == null ? null : request.reason());
    }

    public record RejectRequest(String reason) {}
}
