package com.nexus.backend.staffops.consignment;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.staffops.common.Ops;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Ký gửi đấu giá phía Seller (frontend services/api/consignmentApi.ts). Staff AUCTION / Admin chỉ xem chi tiết. */
@RestController
@RequestMapping("/api/v1")
@Tag(name = "Consignment", description = "Seller gửi ký gửi đấu giá Online/Premium")
public class ConsignmentController {

    private final ConsignmentService service;

    public ConsignmentController(ConsignmentService service) {
        this.service = service;
    }

    public record CreateConsignmentRequest(String product_id, String service_type, BigDecimal desired_reserve) {
    }

    @Operation(summary = "Gửi ký gửi cho sản phẩm APPROVED trong Kho Ký Gửi; mở task CONSIGNMENT_REQUEST cho AUCTION")
    @PostMapping("/seller/consignments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> create(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody CreateConsignmentRequest body) {
        return service.create(user.userId(), body.product_id(), body.service_type(), body.desired_reserve());
    }

    @GetMapping("/seller/consignments")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> list(@AuthenticationPrincipal AuthenticatedUser user) {
        return service.listForSeller(user.userId());
    }

    @Operation(summary = "Chi tiết ký gửi: seller xem hồ sơ của mình; Staff có CONSIGNMENT.VIEW / INBOUND.VIEW và Admin xem mọi hồ sơ")
    @GetMapping("/consignments/{consignmentId}")
    @PreAuthorize("hasRole('SELLER') or hasAuthority('CONSIGNMENT.VIEW') or hasAuthority('INBOUND.VIEW') or hasRole('ADMIN')")
    public Map<String, Object> detail(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId,
                                      Authentication authentication) {
        boolean staffView = Ops.isAdmin(authentication) || authentication.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().startsWith("CONSIGNMENT.VIEW") || a.getAuthority().startsWith("INBOUND.VIEW"));
        return service.detailFor(user.userId(), staffView, consignmentId);
    }

    @PostMapping("/consignments/{consignmentId}/proposals/{proposalId}/accept")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> accept(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId,
                                      @PathVariable String proposalId) {
        return service.accept(user.userId(), consignmentId, proposalId);
    }

    public record ReasonRequest(String reason) {
    }

    @PostMapping("/consignments/{consignmentId}/proposals/{proposalId}/request-revision")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> requestRevision(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId,
                                               @PathVariable String proposalId, @RequestBody(required = false) ReasonRequest body) {
        return service.requestRevision(user.userId(), consignmentId, proposalId, body == null ? null : body.reason());
    }

    @PostMapping("/consignments/{consignmentId}/withdraw")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> withdraw(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId) {
        return service.withdraw(user.userId(), consignmentId);
    }

    @Operation(summary = "Trả phí dịch vụ ký gửi (trừ ví Nexus; phí 0 thì ghi nhận ngay). Premium tự sinh đơn gửi kho")
    @PostMapping("/consignments/{consignmentId}/fee-payments")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> payFee(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId) {
        return service.payFee(user.userId(), consignmentId);
    }

    @PostMapping("/seller/consignments/{consignmentId}/relist-requests")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> relist(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId,
                                      @RequestBody(required = false) Map<String, Object> body) {
        return service.relist(user.userId(), consignmentId, body);
    }

    @io.swagger.v3.oas.annotations.Operation(summary = "Rút yêu cầu tái đấu giá chưa được lên lịch: trả lại quyền miễn phí hoặc hoàn phí đã trừ")
    @PostMapping("/seller/consignments/{consignmentId}/relist-requests/withdraw")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> withdrawRelist(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId) {
        return service.withdrawRelist(user.userId(), consignmentId);
    }

    @io.swagger.v3.oas.annotations.Operation(summary = "Không tái đấu giá sau UNSOLD / Winner bùng: đóng hồ sơ, hoàn phí một lần (Online 100%, Premium 80%)")
    @PostMapping("/seller/consignments/{consignmentId}/decline-relist")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> declineRelist(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId) {
        return service.declineRelist(user.userId(), consignmentId);
    }

    @io.swagger.v3.oas.annotations.Operation(summary = "Theo dõi trả hàng ký gửi về Seller: trạng thái, mã vận đơn GHN, kho gửi và địa chỉ nhận")
    @GetMapping("/seller/consignments/{consignmentId}/return")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> returnDetail(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId) {
        return service.returnDetail(user.userId(), consignmentId);
    }

    @io.swagger.v3.oas.annotations.Operation(summary = "Seller xác nhận đã nhận lại hàng ký gửi trả về (đóng đơn trả)")
    @PostMapping("/seller/consignments/{consignmentId}/return/confirm-received")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> confirmReturnReceived(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId) {
        return service.confirmReturnReceived(user.userId(), consignmentId);
    }

    public record DiscrepancyResponse(String decision, String note) {
    }

    @PostMapping("/seller/consignments/{consignmentId}/inbound/discrepancy-response")
    @PreAuthorize("hasRole('SELLER')")
    public Map<String, Object> respondDiscrepancy(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String consignmentId,
                                                  @RequestBody DiscrepancyResponse body) {
        return service.respondDiscrepancy(user.userId(), consignmentId, body.decision(), body.note());
    }
}
