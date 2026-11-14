package com.nexus.backend.bid.controller;

import com.nexus.backend.common.security.BlockSeller;
import com.nexus.backend.bid.dto.request.PlaceBidRequest;
import com.nexus.backend.bid.dto.response.AuctionBidsResponse;
import com.nexus.backend.bid.dto.response.BidSummaryResponse;
import com.nexus.backend.bid.dto.response.MyBidsResponse;
import com.nexus.backend.bid.dto.response.NextMinimumBidResponse;
import com.nexus.backend.bid.dto.response.PlaceBidResponse;
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.bid.service.BidPlacementService.PlaceResult;
import com.nexus.backend.bid.service.BidRateLimiter;
import com.nexus.backend.bid.service.BidService;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/bids — trang Bid History và phòng đấu giá của buyer. */
@RestController
@RequestMapping("/api/v1/bids")
@Tag(name = "Bid", description = "Đặt giá và lịch sử đấu giá của người mua")
public class BidController {

    private final BidService bidService;
    private final BidPlacementService bidPlacementService;
    private final BidRateLimiter bidRateLimiter;

    public BidController(BidService bidService, BidPlacementService bidPlacementService, BidRateLimiter bidRateLimiter) {
        this.bidService = bidService;
        this.bidPlacementService = bidPlacementService;
        this.bidRateLimiter = bidRateLimiter;
    }

    @Operation(summary = "Giá tối thiểu cho lần đặt giá kế tiếp của một auction đang mở")
    @GetMapping("/next-minimum")
    public NextMinimumBidResponse nextMinimum(@RequestParam(name = "auction_id", required = false) String auctionId) {
        return bidPlacementService.nextMinimum(auctionId);
    }

    @Operation(summary = "Đặt giá (yêu cầu đã khoá cọc trên auction này); 201 bid mới, 200 khi gửi lại cùng Idempotency-Key")
    @BlockSeller // SCRUM-519: Seller nhận 403
    @PostMapping("/place-bid")
    public ResponseEntity<PlaceBidResponse> placeBid(@AuthenticationPrincipal AuthenticatedUser user,
                                                     @RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey,
                                                     @Valid @RequestBody PlaceBidRequest body) {
        bidRateLimiter.check(user.userId());
        PlaceResult result = bidPlacementService.placeBid(user.userId(), body, idempotencyKey);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.body());
    }

    @Operation(summary = "Bid log của một auction, mới nhất trước")
    @GetMapping({"", "/"})
    public AuctionBidsResponse history(@AuthenticationPrincipal AuthenticatedUser user,
                                       @RequestParam(name = "auction_id", required = false) String auctionId,
                                       @RequestParam(name = "page", defaultValue = "1") int page,
                                       @RequestParam(name = "size", defaultValue = "10") int size) {
        return bidPlacementService.history(user.userId(), auctionId, page, size);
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
