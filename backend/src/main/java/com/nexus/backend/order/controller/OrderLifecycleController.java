package com.nexus.backend.order.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.security.BlockSeller;
import com.nexus.backend.order.service.DirectOrderLifecycleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Thao tác sau khi đặt đơn Mua trên sàn (đặc tả v0.8 mục 4.3, 4.5, 7.1). Mỗi API trả trạng thái vòng đời mới nhất:
 * các mốc (confirm_deadline, seller_cancel_until, auto_cancel_at...) và available_actions để giao diện hiện đúng nút.
 */
public final class OrderLifecycleController {

    private OrderLifecycleController() {
    }

    public record ReasonRequest(String reason) {
    }

    public record DecisionRequest(Boolean approve, String note) {
    }

    public record EventRequest(String event, String note) {
    }

    public record PenaltyRequest(Boolean waive, String note) {
    }

    /** Buyer: xem mốc và gửi yêu cầu huỷ trước khi GHN lấy hàng */
    @BlockSeller
    @RestController
    @Tag(name = "Orders", description = "Đơn mua của Buyer")
    public static class Buyer {
        private final DirectOrderLifecycleService service;

        public Buyer(DirectOrderLifecycleService service) {
            this.service = service;
        }

        @Operation(summary = "Mốc thời gian và thao tác khả dụng của đơn Mua trên sàn")
        @GetMapping("/api/v1/orders/{orderId}/lifecycle")
        public Map<String, Object> lifecycle(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
            return service.actionsForBuyer(user.userId(), orderId);
        }

        @Operation(summary = "Gửi yêu cầu huỷ khi GHN chưa lấy hàng; Seller chấp thuận thì hoàn 100%, không phạt hai bên")
        @PostMapping("/api/v1/orders/{orderId}/cancel-request")
        public Map<String, Object> requestCancel(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId,
                                                 @RequestBody(required = false) ReasonRequest body) {
            return service.requestCancel(user.userId(), orderId, body == null ? null : body.reason());
        }
    }

    /** Seller: xác nhận, từ chối, tạo vận đơn, huỷ, trả lời yêu cầu huỷ */
    @RestController
    @PreAuthorize("hasRole('SELLER')")
    @Tag(name = "Seller Orders", description = "Đơn bán của Seller")
    public static class Seller {
        private final DirectOrderLifecycleService service;

        public Seller(DirectOrderLifecycleService service) {
            this.service = service;
        }

        @Operation(summary = "Mốc thời gian, mức phạt nếu huỷ lúc này và thao tác khả dụng")
        @GetMapping("/api/v1/seller/orders/{orderId}/lifecycle")
        public Map<String, Object> lifecycle(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
            return service.actionsForSeller(user.userId(), orderId);
        }

        @Operation(summary = "Xác nhận đơn trong 1 giờ đầu (quá 1 giờ đơn tự xác nhận)")
        @PostMapping("/api/v1/seller/orders/{orderId}/confirm")
        public Map<String, Object> confirm(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
            return service.confirm(user.userId(), orderId);
        }

        @Operation(summary = "Từ chối đơn trong 1 giờ đầu: hoàn 100%, không trừ điểm; lý do không bắt buộc")
        @PostMapping("/api/v1/seller/orders/{orderId}/reject")
        public Map<String, Object> reject(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId,
                                          @RequestBody(required = false) ReasonRequest body) {
            return service.reject(user.userId(), orderId, body == null ? null : body.reason());
        }

        @Operation(summary = "Huỷ đơn khi GHN chưa lấy hàng",
                description = "Trước 24 giờ không phạt; 24-48 giờ trừ 10 điểm (ghi lý do bất khả kháng thì chờ Staff xác minh); sau 48 giờ không được huỷ.")
        @PostMapping("/api/v1/seller/orders/{orderId}/cancel")
        public Map<String, Object> cancel(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId,
                                          @RequestBody(required = false) ReasonRequest body) {
            return service.cancelBySeller(user.userId(), orderId, body == null ? null : body.reason());
        }

        @Operation(summary = "Tạo vận đơn GHN (khai giá tự điền bằng giá trị đơn); hạn 48 giờ kể từ lúc Buyer đặt")
        @PostMapping("/api/v1/seller/orders/{orderId}/waybill")
        public Map<String, Object> waybill(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
            return service.createWaybill(user.userId(), orderId);
        }

        @Operation(summary = "Trả lời yêu cầu huỷ của Buyer (approve=true thì huỷ, hoàn 100%, không phạt)")
        @PostMapping("/api/v1/seller/orders/{orderId}/cancel-request/decision")
        public Map<String, Object> respond(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId,
                                           @RequestBody(required = false) DecisionRequest body) {
            return service.respondCancelRequest(user.userId(), orderId, body != null && Boolean.TRUE.equals(body.approve()),
                    body == null ? null : body.note());
        }
    }

    /** Staff: OPERATIONS ghi nhận sự kiện GHN (demo) và xử lý GHN chậm lấy hàng; SUPPORT xác minh bất khả kháng */
    @RestController
    @Tag(name = "Staff Orders", description = "Vận chuyển và huỷ đơn Mua trên sàn")
    public static class Staff {
        private final DirectOrderLifecycleService service;

        public Staff(DirectOrderLifecycleService service) {
            this.service = service;
        }

        @Operation(summary = "Đơn Mua trên sàn đã có vận đơn GHN cần theo dõi (chờ lấy, đang giao, đang hoàn); delayed=true chỉ đơn GHN chưa lấy sau 4 ngày")
        @org.springframework.web.bind.annotation.GetMapping("/api/v1/staff/orders/direct")
        @PreAuthorize("hasAuthority('OUTBOUND.VIEW')")
        public Map<String, Object> list(@org.springframework.web.bind.annotation.RequestParam(required = false) String status,
                                        @org.springframework.web.bind.annotation.RequestParam(required = false) Boolean delayed) {
            return service.staffList(status, Boolean.TRUE.equals(delayed));
        }

        @Operation(summary = "Ghi nhận sự kiện GHN (demo): PICKED_UP, DELIVERED, DELIVERY_FAILED, BUYER_REFUSED, RETURNED_TO_SELLER")
        @PostMapping("/api/v1/staff/orders/{orderId}/ghn-events")
        @PreAuthorize("hasAuthority('OUTBOUND.DISPATCH')")
        public Map<String, Object> event(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId,
                                         @RequestBody(required = false) EventRequest body) {
            return service.ghnEvent(user.userId(), orderId, body == null ? null : body.event(), body == null ? null : body.note());
        }

        @Operation(summary = "Huỷ đơn vì GHN 4 ngày chưa lấy hàng (phải giữ task ORDER_PICKUP_DELAY): hoàn 100%, không phạt Seller")
        @PostMapping("/api/v1/staff/orders/{orderId}/pickup-delay/cancel")
        @PreAuthorize("hasAuthority('OUTBOUND.DISPATCH')")
        public Map<String, Object> cancelDelayed(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId,
                                                 @RequestBody(required = false) ReasonRequest body) {
            return service.cancelForPickupDelay(user.userId(), orderId, body == null ? null : body.reason());
        }

        @Operation(summary = "SUPPORT xác minh lý do bất khả kháng khi Seller huỷ ở giờ 24-48 (phải giữ task ORDER_CANCEL_REVIEW)")
        @PostMapping("/api/v1/staff/support/order-cancellations/{orderId}/decision")
        @PreAuthorize("hasAuthority('COMPLAINT.HANDLE')")
        public Map<String, Object> penalty(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId,
                                           @RequestBody(required = false) PenaltyRequest body) {
            return service.decideCancelPenalty(user.userId(), orderId, body != null && Boolean.TRUE.equals(body.waive()),
                    body == null ? null : body.note());
        }
    }
}
