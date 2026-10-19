package com.nexus.backend.bid.controller;

import com.nexus.backend.bid.dto.response.BidSummaryResponse;
import com.nexus.backend.bid.dto.response.MyBidsResponse;
import com.nexus.backend.bid.service.BidService;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/bids — phần phục vụ trang Bid History của buyer. */
@RestController
@RequestMapping("/api/v1/bids")
@Tag(name = "Bid", description = "Lịch sử đấu giá của người mua")
public class BidController {

    private final BidService bidService;

    public BidController(BidService bidService) {
        this.bidService = bidService;
    }

    @Operation(summary = "Danh sách bid của tôi: bid mới nhất trên từng auction (lọc theo status/keyword, có phân trang)")
    @GetMapping("/me")
    public MyBidsResponse myBids(@AuthenticationPrincipal AuthenticatedUser user,
                                 @RequestParam(name = "status", required = false) String status,
                                 @RequestParam(name = "keyword", required = false) String keyword,
                                 @RequestParam(name = "page", defaultValue = "1") int page,
                                 @RequestParam(name = "size", defaultValue = "10") int size) {
        return bidService.myBids(user.userId(), status, keyword, page, size);
    }

    @Operation(summary = "Số liệu thống kê bid của tôi (Active / Leading / Outbid / Won ...)")
    @GetMapping("/me/summary")
    public BidSummaryResponse mySummary(@AuthenticationPrincipal AuthenticatedUser user) {
        return bidService.mySummary(user.userId());
    }
}
