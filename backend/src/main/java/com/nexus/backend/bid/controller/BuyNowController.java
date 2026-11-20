package com.nexus.backend.bid.controller;

import com.nexus.backend.bid.dto.response.BuyNowResponse;
import com.nexus.backend.bid.service.BidRateLimiter;
import com.nexus.backend.bid.service.BuyNowService;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.security.BlockSeller;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Mua ngay trong phòng đấu giá (S-27). Cần đăng nhập (SecurityConfig); Seller bị chặn bằng @BlockSeller. */
@RestController
@RequestMapping("/api/v1/auctions")
@Tag(name = "Buy Now", description = "Mua ngay một lô đang đấu giá tại giá Mua ngay")
public class BuyNowController {

    private final BuyNowService buyNowService;
    private final BidRateLimiter bidRateLimiter;

    public BuyNowController(BuyNowService buyNowService, BidRateLimiter bidRateLimiter) {
        this.buyNowService = buyNowService;
        this.bidRateLimiter = bidRateLimiter;
    }

    @Operation(summary = "Mua ngay: chốt phiên tại giá Mua ngay, hoàn cọc người khác, mở hạn thanh toán 24 giờ. "
            + "410 phiên đã đóng; 409 BUY_NOW_NOT_AVAILABLE hoặc chưa khoá cọc; 403 Seller tự mua")
    @BlockSeller
    @PostMapping("/{auctionId}/buy-now")
    public BuyNowResponse buyNow(@AuthenticationPrincipal AuthenticatedUser user,
                                 @PathVariable String auctionId,
                                 @RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey) {
        bidRateLimiter.check(user.userId());
        return buyNowService.buyNow(user.userId(), auctionId, idempotencyKey);
    }
}
