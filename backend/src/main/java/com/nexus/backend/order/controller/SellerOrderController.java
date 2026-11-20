package com.nexus.backend.order.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.order.dto.response.OrderResponse;
import com.nexus.backend.order.dto.response.OrdersPageResponse;
import com.nexus.backend.order.service.OrderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Đơn bán của Seller. Chỉ role SELLER; sellerId luôn lấy từ token. */
@PreAuthorize("hasRole('SELLER')")
@RestController
@RequestMapping("/api/v1/seller/orders")
@Tag(name = "Seller Orders", description = "Đơn bán của Seller (chỉ đọc)")
public class SellerOrderController {

    private final OrderService orders;

    public SellerOrderController(OrderService orders) {
        this.orders = orders;
    }

    @Operation(summary = "Danh sách đơn bán của tôi",
            description = "Chỉ dòng hàng của Seller. Đơn chung nhiều Seller có amounts_scope=SELLER_ITEMS: chỉ subtotal dòng hàng, bỏ phí/voucher/tổng tiền chưa được phân bổ.")
    @GetMapping
    public OrdersPageResponse list(@AuthenticationPrincipal AuthenticatedUser user,
                                   @RequestParam(required = false) String status,
                                   @RequestParam(name = "payment_status", required = false) String paymentStatus,
                                   @RequestParam(required = false) String keyword,
                                   @RequestParam(defaultValue = "1") int page,
                                   @RequestParam(defaultValue = "" + OrderService.DEFAULT_SIZE) int size) {
        return orders.sellerOrders(user.userId(), status, paymentStatus, keyword, page, size);
    }

    @Operation(summary = "Chi tiết đơn bán của tôi", description = "Kèm địa chỉ giao hàng (chỉ Seller của đơn). Đơn của người khác trả 404.")
    @GetMapping("/{orderId}")
    public OrderResponse detail(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
        return orders.sellerOrder(user.userId(), orderId);
    }
}
