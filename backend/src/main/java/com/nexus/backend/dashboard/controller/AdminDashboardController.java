package com.nexus.backend.dashboard.controller;

import com.nexus.backend.dashboard.dto.AdminDashboardResponse;
import com.nexus.backend.dashboard.service.AdminDashboardService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/admin/dashboard — chỉ ADMIN, khai báo ở SecurityConfig. */
@RestController
@RequestMapping("/api/v1/admin/dashboard")
@Tag(name = "Admin Dashboard", description = "Số liệu tổng hợp cho quản trị viên")
public class AdminDashboardController {

    private final AdminDashboardService service;

    public AdminDashboardController(AdminDashboardService service) {
        this.service = service;
    }

    @Operation(summary = "Số liệu dashboard theo kỳ, giờ Việt Nam",
            description = "period: 7D, 30D (mặc định), 90D hoặc YTD. Trường null nghĩa là Nexus chưa ghi nhận số liệu đó.")
    @GetMapping
    public AdminDashboardResponse get(@RequestParam(defaultValue = "30D") String period) {
        return service.get(period);
    }
}
