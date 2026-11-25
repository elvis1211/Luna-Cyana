package com.nexus.backend.order.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.security.BlockSeller;
import com.nexus.backend.order.dto.request.DirectOrderQuoteRequest;
import com.nexus.backend.order.dto.request.DirectOrderRequest;
import com.nexus.backend.order.dto.response.DirectOrderPlacedResponse;
import com.nexus.backend.order.dto.response.DirectOrderQuoteResponse;
import com.nexus.backend.order.dto.response.OrderResponse;
import com.nexus.backend.order.dto.response.OrdersPageResponse;
import com.nexus.backend.order.service.DirectOrderService;
import com.nexus.backend.order.service.OrderService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Đơn mua của Buyer. userId luôn lấy từ token. Tài khoản SELLER nhận 403 như các API mua hàng khác (@BlockSeller). */
@BlockSeller
@RestController
@RequestMapping("/api/v1/orders")
@Tag(name = "Orders", description = "Đơn mua của Buyer và đặt mua sản phẩm giá cố định")
public class BuyerOrderController {

    private final OrderService orders;
    private final DirectOrderService directOrders;

    public BuyerOrderController(OrderService orders, DirectOrderService directOrders) {
        this.orders = orders;
        this.directOrders = directOrders;
    }

    @Operation(summary = "Báo giá đặt mua giá cố định",
            description = "total_amount = subtotal_amount + shipping_fee (GHN). Dùng total_amount làm expected_total khi đặt mua.")
    @PostMapping("/quote")
    public DirectOrderQuoteResponse quote(@AuthenticationPrincipal AuthenticatedUser user,
                                          @Valid @RequestBody DirectOrderQuoteRequest body) {
        return directOrders.quote(user.userId(), body);
    }

    @Operation(summary = "Đặt mua sản phẩm giá cố định (VNPAY hoặc COD)",
            description = "Header Idempotency-Key (UUID) bắt buộc; gửi lại cùng key trả đúng đơn đã tạo. "
                    + "VNPAY: giữ hàng 15 phút, trả payment_url và hold_expires_at. COD: đơn chờ Seller xác nhận, payment_status UNPAID. "
                    + "WALLET: trừ Ví Luna Cyana ngay, đơn chờ Seller xác nhận, payment_status PAID; thiếu số dư 402. "
                    + "409 PENDING_VNPAY_HOLD khi hết hàng vì chính Buyer đang có đơn VNPAY chờ thanh toán giữ sản phẩm. "
                    + "409 hết hàng / sản phẩm không bán trực tiếp / tổng tiền đã đổi; 403 Seller tự mua.")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DirectOrderPlacedResponse place(@AuthenticationPrincipal AuthenticatedUser user,
                                           @RequestHeader("Idempotency-Key") UUID key,
                                           @Valid @RequestBody DirectOrderRequest body, HttpServletRequest http) {
        return directOrders.place(user.userId(), key, body, http.getRemoteAddr());
    }

    @Operation(summary = "Thanh toán lại VNPAY trong hạn giữ hàng",
            description = "Mở link VNPAY mới; hạn giữ hàng vẫn là hạn gốc (không gia hạn 15 phút). 410 khi đã hết hạn.")
    @PostMapping("/{orderId}/vnpay-payment")
    public DirectOrderPlacedResponse retryPayment(@AuthenticationPrincipal AuthenticatedUser user,
                                                  @PathVariable String orderId, HttpServletRequest http) {
        return directOrders.retryPayment(user.userId(), orderId, http.getRemoteAddr());
    }

    @Operation(summary = "Huỷ đơn VNPAY đang chờ thanh toán",
            description = "Trả hàng đang giữ về kho ngay (vd. để đổi sang COD hoặc Ví Luna Cyana). Đơn đặt từ giỏ thì huỷ cả nhóm. "
                    + "409 khi đơn không còn chờ thanh toán hoặc VNPAY báo đã trả.")
    @PostMapping("/{orderId}/cancel-pending-payment")
    public java.util.Map<String, Object> cancelPendingPayment(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
        return directOrders.cancelPendingPayment(user.userId(), orderId);
    }

    @Operation(summary = "Danh sách đơn mua của tôi",
            description = "status: trạng thái đơn; payment_status: UNPAID|PENDING|PAID|HELD; keyword: tìm theo tên sản phẩm. "
                    + "page bắt đầu từ 1, size tối đa 100. Mới nhất trước.")
    @GetMapping
    public OrdersPageResponse list(@AuthenticationPrincipal AuthenticatedUser user,
                                   @RequestParam(required = false) String status,
                                   @RequestParam(name = "payment_status", required = false) String paymentStatus,
                                   @RequestParam(required = false) String keyword,
                                   @RequestParam(defaultValue = "1") int page,
                                   @RequestParam(defaultValue = "" + OrderService.DEFAULT_SIZE) int size) {
        return orders.buyerOrders(user.userId(), status, paymentStatus, keyword, page, size);
    }

    @Operation(summary = "Chi tiết đơn mua của tôi", description = "Đơn của người khác trả 404.")
    @GetMapping("/{orderId}")
    public OrderResponse detail(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
        return orders.buyerOrder(user.userId(), orderId);
    }
}
