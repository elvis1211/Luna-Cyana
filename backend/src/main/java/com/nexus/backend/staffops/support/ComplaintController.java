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
                                      @RequestPart(name = "evidence", required = false) List<MultipartFile> evidence,
                                      @RequestParam(required = false) Integer quantity) {
        return service.create(user.userId(), orderId, productId, auctionId, reason, statement, sealIntact, evidence, quantity);
    }

    public record ShipBackRequest(String tracking_code) {
    }

    @Operation(summary = "Buyer báo đã gửi hàng trả (trong hạn ship_back_by, mặc định 7 ngày sau khi được chấp nhận); quá hạn khiếu nại tự đóng")
    @PostMapping("/api/v1/buyer/complaints/{complaintId}/ship-back")
    @PreAuthorize("hasRole('BUYER')")
    public Map<String, Object> shipBack(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId,
                                        @RequestBody(required = false) ShipBackRequest body) {
        return service.shipBack(user.userId(), complaintId, body == null ? null : body.tracking_code());
    }

    // ------------------------------------------------------------------ Seller

    @Operation(summary = "Seller xem khiếu nại / Return của sản phẩm mình bán; lọc status")
    @GetMapping("/api/v1/seller/complaints")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> sellerList(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam(required = false) String status) {
        return service.listForSeller(user.userId(), status);
    }

    @GetMapping("/api/v1/seller/complaints/{complaintId}")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> sellerDetail(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId) {
        return service.detailForSeller(user.userId(), complaintId);
    }

    @Operation(summary = "Seller phản hồi trước khi Support quyết định (multipart: statement, evidence tuỳ chọn, ví dụ ảnh đóng gói)")
    @PostMapping(value = "/api/v1/seller/complaints/{complaintId}/response", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> sellerRespond(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId,
                                             @RequestParam(required = false) String statement,
                                             @RequestPart(name = "evidence", required = false) List<MultipartFile> evidence) {
        return service.sellerRespond(user.userId(), complaintId, statement, evidence);
    }

    public record ReceivedRequest(Boolean condition_ok, String note) {
    }

    @Operation(summary = "Seller xác nhận đã nhận hàng trả (hàng Mua trên sàn). condition_ok=false (bắt buộc note) thì chờ Support xem lại")
    @PostMapping("/api/v1/seller/complaints/{complaintId}/received")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> sellerReceived(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId,
                                              @RequestBody(required = false) ReceivedRequest body) {
        return service.sellerReceived(user.userId(), complaintId, body == null ? null : body.condition_ok(), body == null ? null : body.note());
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

    /** damage_cause: TRANSPORT | ORIGINAL (bắt buộc khi lý do DAMAGED) */
    public record NoteRequest(String note, String damage_cause) {
    }

    public record DecisionRequest(String decision, String note) {
    }

    public record GhnClaimRequest(String status, java.math.BigDecimal amount, String note) {
    }

    public record ReasonRequest(String reason) {
    }

    @PostMapping("/api/v1/staff/complaints/{complaintId}/accept")
    @PreAuthorize("hasAuthority('COMPLAINT.HANDLE')")
    public Map<String, Object> accept(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId,
                                      @RequestBody(required = false) NoteRequest body) {
        return service.accept(user.userId(), complaintId, body == null ? null : body.note(), body == null ? null : body.damage_cause());
    }

    @PostMapping("/api/v1/staff/complaints/{complaintId}/reject")
    @PreAuthorize("hasAuthority('COMPLAINT.HANDLE')")
    public Map<String, Object> reject(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId,
                                      @RequestBody(required = false) ReasonRequest body) {
        return service.reject(user.userId(), complaintId, body == null ? null : body.reason());
    }

    @Operation(summary = "Support chốt hàng trả về Seller: REFUND (chuyển Finance hoàn tiền) hoặc REJECT (đóng, không hoàn); bắt buộc note")
    @PostMapping("/api/v1/staff/complaints/{complaintId}/return-review")
    @PreAuthorize("hasAuthority('COMPLAINT.HANDLE')")
    public Map<String, Object> resolveReturn(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId,
                                             @RequestBody(required = false) DecisionRequest body) {
        return service.resolveReturn(user.userId(), complaintId, body == null ? null : body.decision(), body == null ? null : body.note());
    }

    @Operation(summary = "Ghi trạng thái khiếu nại GHN (demo): FILED → IN_REVIEW → APPROVED/REJECTED → PAID; PAID cộng bồi thường vào ví Seller")
    @PostMapping("/api/v1/staff/complaints/{complaintId}/ghn-claim")
    @PreAuthorize("hasAuthority('COMPLAINT.HANDLE')")
    public Map<String, Object> ghnClaim(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String complaintId,
                                        @RequestBody(required = false) GhnClaimRequest body) {
        return service.updateGhnClaim(user.userId(), complaintId, body == null ? null : body.status(),
                body == null ? null : body.amount(), body == null ? null : body.note());
    }

    @PostMapping("/api/v1/staff/complaints/{complaintId}/return-shipment/refresh")
    @PreAuthorize("hasAuthority('COMPLAINT.VIEW')")
    public Map<String, Object> refresh(@PathVariable String complaintId) {
        return service.refreshShipment(complaintId);
    }
}
