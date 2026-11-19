package com.nexus.backend.auction.controller;

import com.nexus.backend.auction.dto.request.RejectAuctionRequest;
import com.nexus.backend.auction.dto.response.AuctionReviewDetailResponse;
import com.nexus.backend.auction.dto.response.AuctionReviewListResponse;
import com.nexus.backend.auction.dto.response.AuctionReviewResponse;
import com.nexus.backend.auction.dto.response.AuctionReviewSummaryResponse;
import com.nexus.backend.auction.service.StaffAuctionService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/staff/auctions — quyền AUCTION.REVIEW/APPROVE/REJECT khai báo ở SecurityConfig. */
@RestController
@RequestMapping("/api/v1/staff/auctions")
@Tag(name = "Staff Auction", description = "Kiểm duyệt phiên đấu giá do seller gửi")
public class StaffAuctionController {

    private final StaffAuctionService staffAuctionService;

    public StaffAuctionController(StaffAuctionService staffAuctionService) {
        this.staffAuctionService = staffAuctionService;
    }

    @Operation(summary = "Danh sách phiên theo trạng thái kiểm duyệt",
            description = "status: PENDING_REVIEW (mặc định, gửi sớm nhất lên trước) hoặc REJECTED (mới xử lý lên trước). page bắt đầu từ 1. "
                    + "Bộ lọc tuỳ chọn, kết hợp AND: keyword (ID hoặc tên sản phẩm), categoryId (CAT-001), seller (một phần tên), "
                    + "submittedFrom/submittedTo (yyyy-MM-dd, giờ Việt Nam, gồm cả hai ngày).")
    @GetMapping
    public AuctionReviewListResponse list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String categoryId,
            @RequestParam(required = false) String seller,
            @RequestParam(required = false) String submittedFrom,
            @RequestParam(required = false) String submittedTo,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size) {
        return staffAuctionService.list(status, keyword, categoryId, seller, submittedFrom, submittedTo, page, size);
    }

    @Operation(summary = "Số liệu dashboard: đang chờ duyệt, đã duyệt và đã từ chối trong hôm nay (giờ Việt Nam); toàn cục, không theo bộ lọc của danh sách")
    @GetMapping("/summary")
    public AuctionReviewSummaryResponse summary() {
        return staffAuctionService.summary();
    }

    @Operation(summary = "Chi tiết một phiên (mọi trạng thái) cho màn hình duyệt, kèm bước giá, tiền cọc và tóm tắt seller; chỉ đọc, không tính lượt xem")
    @GetMapping("/{auctionId}")
    public AuctionReviewDetailResponse detail(@PathVariable String auctionId) {
        return staffAuctionService.get(parseAuctionId(auctionId));
    }

    @Operation(summary = "Duyệt phiên: PENDING_REVIEW -> SCHEDULED")
    @PostMapping("/{auctionId}/approve")
    public AuctionReviewResponse approve(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String auctionId) {
        return staffAuctionService.approve(user.userId(), parseAuctionId(auctionId));
    }

    @Operation(summary = "Từ chối phiên kèm lý do: PENDING_REVIEW -> REJECTED")
    @PostMapping("/{auctionId}/reject")
    public AuctionReviewResponse reject(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable String auctionId,
            @Valid @RequestBody RejectAuctionRequest body) {
        return staffAuctionService.reject(user.userId(), parseAuctionId(auctionId), body.reason());
    }

    public record BidIncrementSelection(
            @com.fasterxml.jackson.annotation.JsonProperty("bid_increment_percent") java.math.BigDecimal percent) {}

    @PostMapping("/{auctionId}/bid-increment")
    @Operation(summary = "AUCTION chọn bước giá trước duyệt: 5%, 10%, 15% hoặc tuỳ chỉnh >= 5%")
    public void selectBidIncrement(@AuthenticationPrincipal AuthenticatedUser user,
                                   @PathVariable String auctionId,
                                   @RequestBody BidIncrementSelection body) {
        staffAuctionService.selectBidIncrement(user.userId(), parseAuctionId(auctionId), body.percent());
    }

    private Long parseAuctionId(String rawId) {
        try {
            return Long.parseLong(rawId.replaceAll("(?i)^AUC-?", "").trim());
        } catch (NumberFormatException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid auctionId format");
        }
    }
}
