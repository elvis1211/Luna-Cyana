package com.nexus.backend.order.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.security.BlockSeller;
import com.nexus.backend.order.dto.response.OrderResponse;
import com.nexus.backend.order.dto.response.OrdersPageResponse;
import com.nexus.backend.order.service.OrderService;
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
@Tag(name = "Orders", description = "Đơn mua của Buyer (chỉ đọc)")
public class BuyerOrderController {

    private final OrderService orders;

    public BuyerOrderController(OrderService orders) {
        this.orders = orders;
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
