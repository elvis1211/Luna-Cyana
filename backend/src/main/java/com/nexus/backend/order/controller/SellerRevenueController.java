package com.nexus.backend.order.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.order.service.SellerRevenueService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Doanh thu của Seller theo kênh bán (Mua trên sàn tách khỏi đấu giá). */
@PreAuthorize("hasRole('SELLER')")
@RestController
@RequestMapping("/api/v1/seller/revenue")
@Tag(name = "Seller Revenue", description = "Doanh thu của Seller")
public class SellerRevenueController {

    private final SellerRevenueService revenue;

    public SellerRevenueController(SellerRevenueService revenue) {
        this.revenue = revenue;
    }

    @Operation(summary = "Doanh thu Mua trên sàn: đã bán, phí sàn, thực nhận, đã/chờ giải ngân, đang xử lý, 6 tháng gần nhất, đơn gần đây")
    @GetMapping("/direct-sale")
    public Map<String, Object> directSale(@AuthenticationPrincipal AuthenticatedUser user) {
        return revenue.directSale(user.userId());
    }
}
