package com.nexus.backend.staffops.session;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Hủy phiên theo ngưỡng Reserve (mục 6.8): Auction Staff hủy hoặc trình đơn, Admin duyệt đơn từ ngưỡng trở lên. */
@RestController
@Tag(name = "Auction Cancellation", description = "Hủy phiên: dưới ngưỡng Auction tự quyết, từ ngưỡng Admin duyệt; hoàn 100% cọc")
public class AuctionCancelController {

    private final AuctionCancelService service;

    public AuctionCancelController(AuctionCancelService service) {
        this.service = service;
    }

    /** evidence: danh sách URL ảnh/tài liệu (tối đa 10) */
    public record CancelRequest(String reason, List<String> evidence) {
    }

    public record NoteRequest(String note) {
    }

    // ------------------------------------------------------------------ STAFF AUCTION

    @Operation(summary = "Hủy phiên SCHEDULED/ACTIVE (bắt buộc lý do)",
            description = "Reserve dưới ngưỡng (mặc định 50 triệu) hoặc người gọi là Admin: hủy ngay, hoàn 100% cọc. "
                    + "Từ ngưỡng trở lên: tạo đơn PENDING chờ Admin duyệt (phiên chưa đổi). Trả về đơn hủy.")
    @PostMapping("/api/v1/staff/auctions/{auctionId}/cancel")
    @PreAuthorize("hasAnyAuthority('AUCTION.CANCEL', 'ROLE_ADMIN')")
    public Map<String, Object> cancel(@AuthenticationPrincipal AuthenticatedUser user, Authentication authentication,
                                      @PathVariable String auctionId, @RequestBody(required = false) CancelRequest body) {
        return service.request(user.userId(), Ops.isAdmin(authentication), auctionId,
                body == null ? null : body.reason(), body == null ? null : body.evidence());
    }

    @Operation(summary = "Ngưỡng hủy của một phiên: cancellable, requires_admin, pending_request_id")
    @GetMapping("/api/v1/staff/auction/cancellations/policy/{auctionId}")
    @PreAuthorize("hasAnyAuthority('AUCTION.CANCEL', 'ROLE_ADMIN')")
    public Map<String, Object> policy(@PathVariable String auctionId) {
        return service.policy(Ops.parse(PublicId.AUCTION, auctionId));
    }

    @Operation(summary = "Danh sách đơn hủy phiên; lọc status (PENDING/APPROVED/REJECTED/WITHDRAWN/VOID), auction_id")
    @GetMapping("/api/v1/staff/auction/cancellations")
    @PreAuthorize("hasAnyAuthority('AUCTION.CANCEL', 'ROLE_ADMIN')")
    public Map<String, Object> staffList(@RequestParam(required = false) String status,
                                         @RequestParam(name = "auction_id", required = false) String auctionId,
                                         @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.list(status, auctionId, page, size);
    }

    @GetMapping("/api/v1/staff/auction/cancellations/{requestId}")
    @PreAuthorize("hasAnyAuthority('AUCTION.CANCEL', 'ROLE_ADMIN')")
    public Map<String, Object> staffDetail(@PathVariable String requestId) {
        return service.detail(requestId);
    }

    @Operation(summary = "Người lập rút đơn hủy đang chờ duyệt")
    @PostMapping("/api/v1/staff/auction/cancellations/{requestId}/withdraw")
    @PreAuthorize("hasAnyAuthority('AUCTION.CANCEL', 'ROLE_ADMIN')")
    public Map<String, Object> withdraw(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String requestId) {
        return service.withdraw(user.userId(), requestId);
    }

    // ------------------------------------------------------------------ ADMIN

    @Operation(summary = "Admin xem đơn hủy phiên (PENDING lên đầu)")
    @GetMapping("/api/v1/admin/auction-cancellations")
    public Map<String, Object> adminList(@RequestParam(required = false) String status,
                                         @RequestParam(name = "auction_id", required = false) String auctionId,
                                         @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.list(status, auctionId, page, size);
    }

    @GetMapping("/api/v1/admin/auction-cancellations/{requestId}")
    public Map<String, Object> adminDetail(@PathVariable String requestId) {
        return service.detail(requestId);
    }

    @Operation(summary = "Admin duyệt hủy: hủy phiên, hoàn 100% cọc; phiên đã kết thúc thì đơn VOID")
    @PostMapping("/api/v1/admin/auction-cancellations/{requestId}/approve")
    public Map<String, Object> approve(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String requestId,
                                       @RequestBody(required = false) NoteRequest body) {
        return service.decide(user.userId(), requestId, true, body == null ? null : body.note());
    }

    @Operation(summary = "Admin từ chối hủy (bắt buộc ghi chú); phiên tiếp tục")
    @PostMapping("/api/v1/admin/auction-cancellations/{requestId}/reject")
    public Map<String, Object> reject(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String requestId,
                                      @RequestBody(required = false) NoteRequest body) {
        return service.decide(user.userId(), requestId, false, body == null ? null : body.note());
    }
}
