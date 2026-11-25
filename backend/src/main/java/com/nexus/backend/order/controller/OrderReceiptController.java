package com.nexus.backend.order.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.security.BlockSeller;
import com.nexus.backend.order.service.OrderReceiptService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Buyer xác nhận đã nhận hàng (đơn Mua trên sàn và đơn đấu giá). */
@BlockSeller
@RestController
@RequestMapping("/api/v1/orders")
@Tag(name = "Orders", description = "Đơn mua của Buyer và đặt mua sản phẩm giá cố định")
public class OrderReceiptController {

    private final OrderReceiptService receipts;

    public OrderReceiptController(OrderReceiptService receipts) {
        this.receipts = receipts;
    }

    @Operation(summary = "Xác nhận đã nhận hàng",
            description = "Đơn DELIVERED -> COMPLETED ngay; Buyer không yêu cầu trả hàng (Return) được nữa; payout của Seller "
                    + "và +2 điểm uy tín được xét ngay. 409 khi đơn chưa giao, đã hoàn tất hoặc có Return đang xử lý. "
                    + "Không xác nhận thì hệ thống tự hoàn tất sau 7 ngày kể từ lúc giao.")
    @PostMapping("/{orderId}/confirm-received")
    public Map<String, Object> confirmReceived(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String orderId) {
        return receipts.confirmReceived(user.userId(), orderId);
    }
}
