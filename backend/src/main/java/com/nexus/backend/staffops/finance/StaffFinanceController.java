package com.nexus.backend.staffops.finance;

import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Tài chính của nhóm FINANCE (SCRUM-556). */
@RestController
@RequestMapping("/api/v1/staff")
@Tag(name = "Staff Finance", description = "Giải ngân, đối soát COD, hoàn tiền, báo cáo doanh thu, sự cố thanh toán")
public class StaffFinanceController {

    private final StaffFinanceService service;

    public StaffFinanceController(StaffFinanceService service) {
        this.service = service;
    }

    @GetMapping("/finance/dashboard")
    @PreAuthorize("hasAuthority('PAYOUT.VIEW')")
    public Map<String, Object> dashboard(@AuthenticationPrincipal AuthenticatedUser user) {
        return service.dashboard(user.userId());
    }

    @GetMapping("/payouts")
    @PreAuthorize("hasAuthority('PAYOUT.VIEW')")
    public Map<String, Object> payouts(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam(required = false) String status,
                                       @RequestParam(required = false) String source, @RequestParam(required = false) String q,
                                       @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.payouts(user.userId(), status, source, q, page, size);
    }

    @GetMapping("/payouts/{payoutId}")
    @PreAuthorize("hasAuthority('PAYOUT.VIEW')")
    public Map<String, Object> payout(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String payoutId) {
        return service.payout(user.userId(), payoutId);
    }

    @Operation(summary = "Đề xuất = giải ngân luôn (Đặc tả v0.7 bỏ duyệt kép): cộng ví seller, ghi sổ PAYOUT, audit PAYOUT_RELEASED")
    @PostMapping("/payouts/{payoutId}/propose")
    @PreAuthorize("hasAuthority('PAYOUT.APPROVE')")
    public Map<String, Object> propose(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String payoutId) {
        return service.release(user.userId(), payoutId);
    }

    @Operation(summary = "Không còn bước người duyệt thứ hai: luôn 409")
    @PostMapping("/payouts/{payoutId}/approve")
    @PreAuthorize("hasAuthority('PAYOUT.APPROVE')")
    public Map<String, Object> approve(@PathVariable String payoutId) {
        return service.approve();
    }

    @PostMapping("/payouts/{payoutId}/release")
    @PreAuthorize("hasAuthority('PAYOUT.APPROVE')")
    public Map<String, Object> release(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String payoutId) {
        return service.release(user.userId(), payoutId);
    }

    public record ReasonRequest(String reason) {
    }

    @PostMapping("/payouts/{payoutId}/hold")
    @PreAuthorize("hasAuthority('PAYOUT.APPROVE')")
    public Map<String, Object> hold(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String payoutId,
                                    @RequestBody(required = false) ReasonRequest body) {
        return service.hold(user.userId(), payoutId, body == null ? null : body.reason());
    }

    @PostMapping("/payouts/{payoutId}/unhold")
    @PreAuthorize("hasAuthority('PAYOUT.APPROVE')")
    public Map<String, Object> unhold(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String payoutId,
                                      @RequestBody(required = false) ReasonRequest body) {
        return service.unhold(user.userId(), payoutId, body == null ? null : body.reason());
    }

    @GetMapping("/cod/orders")
    @PreAuthorize("hasAuthority('PAYMENT.RECONCILE')")
    public Map<String, Object> cod(@RequestParam(required = false) String tab, @RequestParam(required = false) String from,
                                   @RequestParam(required = false) String to, @RequestParam(required = false) String q,
                                   @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.codOrders(tab, from, to, q, page, size);
    }

    public record OrderIdsRequest(List<String> order_ids) {
    }

    @PostMapping("/cod/reconcile")
    @PreAuthorize("hasAuthority('PAYMENT.RECONCILE')")
    public Map<String, Object> reconcile(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody OrderIdsRequest body) {
        return service.reconcile(user.userId(), body.order_ids());
    }

    @GetMapping("/refunds/claims")
    @PreAuthorize("hasAuthority('REFUND.VIEW')")
    public List<Map<String, Object>> refundClaims() {
        return service.refundClaims();
    }

    public record RefundRequest(String claim_id, BigDecimal amount, String note) {
    }

    @PostMapping("/refunds")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('REFUND.CREATE')")
    public Map<String, Object> refund(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody RefundRequest body) {
        return service.recordRefund(user.userId(), body.claim_id(), body.amount(), body.note());
    }

    @GetMapping("/reports/revenue")
    @PreAuthorize("hasAuthority('REPORT.REVENUE.VIEW')")
    public Map<String, Object> revenue(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.revenue(from, to);
    }

    @GetMapping("/payment-incidents")
    @PreAuthorize("hasAuthority('PAYMENT.RECONCILE')")
    public List<Map<String, Object>> incidents() {
        return service.incidents();
    }

    public record VerdictRequest(String verdict, String note) {
    }

    @PostMapping("/payment-incidents/{caseId}/verify")
    @PreAuthorize("hasAuthority('PAYMENT.RECONCILE')")
    public Map<String, Object> verify(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String caseId,
                                      @RequestBody VerdictRequest body) {
        return service.verifyIncident(user.userId(), caseId, body.verdict(), body.note());
    }
}
