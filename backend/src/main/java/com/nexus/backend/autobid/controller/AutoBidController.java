package com.nexus.backend.autobid.controller;

import com.nexus.backend.common.security.BlockSeller;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.autobid.dto.request.AutoBidRequest;
import com.nexus.backend.autobid.dto.response.AutoBidDetailResponse;
import com.nexus.backend.autobid.dto.response.AutoBidResponse;
import com.nexus.backend.autobid.service.AutoBidService;
import com.nexus.backend.autobid.service.AutoBidService.UpsertResult;
import com.nexus.backend.bid.service.BidRateLimiter;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/auto-bids — bật/sửa/tắt auto-bid (proxy bidding). */
@BlockSeller // SCRUM-519: Seller nhận 403
@RestController
@RequestMapping("/api/v1/auto-bids")
@Tag(name = "AutoBid", description = "Đặt giá tự động (proxy bidding)")
public class AutoBidController {

    private final AutoBidService autoBidService;
    private final BidRateLimiter bidRateLimiter;

    public AutoBidController(AutoBidService autoBidService, BidRateLimiter bidRateLimiter) {
        this.autoBidService = autoBidService;
        this.bidRateLimiter = bidRateLimiter;
    }

    @Operation(summary = "Tạo hoặc cập nhật auto-bid trên một auction (201 khi tạo mới, 200 khi cập nhật)")
    @PutMapping("/{auctionId}")
    public ResponseEntity<AutoBidResponse> upsert(@AuthenticationPrincipal AuthenticatedUser user,
                                                  @PathVariable("auctionId") String auctionId,
                                                  @Valid @RequestBody AutoBidRequest body) {
        bidRateLimiter.check(user.userId());
        UpsertResult result = autoBidService.upsert(user.userId(), auctionId, body);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.body());
    }

    @Operation(summary = "Auto-bid của tôi trên một auction (404 nếu chưa bật)")
    @GetMapping("/{auctionId}")
    public AutoBidDetailResponse get(@AuthenticationPrincipal AuthenticatedUser user,
                                     @PathVariable("auctionId") String auctionId) {
        return autoBidService.get(user.userId(), auctionId);
    }

    @Operation(summary = "Tắt auto-bid; các bid đã đặt vẫn giữ hiệu lực")
    @DeleteMapping("/{auctionId}")
    public DeactivateResponse deactivate(@AuthenticationPrincipal AuthenticatedUser user,
                                         @PathVariable("auctionId") String auctionId) {
        autoBidService.deactivate(user.userId(), auctionId);
        return new DeactivateResponse("Auto-bid deactivated", auctionId);
    }

    /** Body của DELETE /auto-bids/{auction_id} (khớp type DeactivateAutoBidResponse ở frontend). */
    public record DeactivateResponse(
            @JsonProperty("message") String message,
            @JsonProperty("auction_id") String auctionId) {
    }
}
