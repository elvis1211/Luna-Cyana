package com.nexus.backend.staffops.support;

import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Khiếu nại trả hàng: người mua gửi, Staff SUPPORT xử lý (SCRUM-557). */
@RestController
@Tag(name = "Complaint", description = "Khiếu nại trả hàng của người mua và xử lý của nhóm SUPPORT")
public class ComplaintController {

    private final ComplaintService service;

    public ComplaintController(ComplaintService service) {
        this.service = service;
    }

    // ------------------------------------------------------------------ Buyer

    @Operation(summary = "Người mua gửi khiếu nại (multipart, bắt buộc evidence) cho sản phẩm trong đơn đã giao, trong cửa sổ 7 ngày")
    @PostMapping(value = "/api/v1/buyer/complaints", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('BUYER')")
    public Map<String, Object> create(@AuthenticationPrincipal AuthenticatedUser user,
                                      @RequestParam(name = "order_id", required = false) String orderId,
                                      @RequestParam(name = "product_id", required = false) String productId,
                                      @RequestParam(name = "auction_id", required = false) String auctionId,
                                      @RequestParam(required = false) String reason,
                                      @RequestParam(required = false) String statement,
                                      @RequestParam(name = "seal_intact", required = false) Boolean sealIntact,
                                      @RequestPart(name = "evidence", required = false) List<MultipartFile> evidence) {
        return service.create(user.userId(), orderId, productId, auctionId, reason, statement, sealIntact, evidence);
    }

    @GetMapping("/api/v1/buyer/complaints")
    @PreAuthorize("hasRole('BUYER')")
    public Map<String, Object> mine(@AuthenticationPrincipal AuthenticatedUser user) {
        return service.listForBuyer(user.userId());
    }

    // ------------------------------------------------------------------ Staff SUPPORT

    @GetMapping("/api/v1/staff/support/dashboard")
    @PreAuthorize("hasAuthority('COMPLAINT.VIEW')")
    public Map<String, Object> dashboard() {
        return service.dashboard();
    }

    @GetMapping("/api/v1/staff/complaints")
    @PreAuthorize("hasAuthority('COMPLAINT.VIEW')")
    public Map<String, Object> list(@RequestParam(required = false) String status, @RequestParam(required = false) String q) {
        return service.list(status, q);
    }

    @GetMapping("/api/v1/staff/complaints/{complaintId}")
    @PreAuthorize("hasAuthority('COMPLAINT.VIEW')")
    public Map<String, Object> detail(@PathVariable String complaintId) {
        return service.detail(complaintId);
    }

    public record NoteRequest(String note) {
    }

    public record ReasonRequest(String reason) {
    }

    @PostMapping("/api/v1/staff/complaints/{complaintId}/accept")
    @PreAuthorize("hasAuthority('COMPLAINT.HANDLE')")
    public Map<String, Object> accept(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId,
                                      @RequestBody(required = false) NoteRequest body) {
        return service.accept(user.userId(), complaintId, body == null ? null : body.note());
    }

    @PostMapping("/api/v1/staff/complaints/{complaintId}/reject")
    @PreAuthorize("hasAuthority('COMPLAINT.HANDLE')")
    public Map<String, Object> reject(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId,
                                      @RequestBody(required = false) ReasonRequest body) {
        return service.reject(user.userId(), complaintId, body == null ? null : body.reason());
    }

    @PostMapping("/api/v1/staff/complaints/{complaintId}/return-shipment/refresh")
    @PreAuthorize("hasAuthority('COMPLAINT.VIEW')")
    public Map<String, Object> refresh(@PathVariable String complaintId) {
        return service.refreshShipment(complaintId);
    }
}
