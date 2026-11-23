package com.nexus.backend.auction.controller;

import com.nexus.backend.auction.dto.request.CancelAuctionRequest;
import com.nexus.backend.auction.dto.request.CreateAuctionRequest;
import com.nexus.backend.auction.dto.request.UpdateAuctionRequest;
import com.nexus.backend.auction.dto.response.SellerAuctionListResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionResponse;
import com.nexus.backend.auction.dto.response.SellerAuctionSummaryResponse;
import com.nexus.backend.auction.service.SellerAuctionService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Controller phục vụ các chức năng Seller Auction theo User Story:
 * - Act-01: Lấy danh sách các product của seller đang được đấu giá.
 * - Act-02: Search, filter product (theo từ khoá, tab/status, sắp xếp, phân trang).
 * - Act-03: Tạo auction (DRAFT hoặc SCHEDULED).
 * - Act-04: Thống kê các Auction gồm Total auctions, Live now, Upcoming, Drafts...
 * Cùng các action trên UI: xem chi tiết, cập nhật, hủy auction.
 */
@RestController
@RequestMapping("/api/v1/auction")
@Tag(name = "Seller Auction", description = "Quản lý và thống kê phiên đấu giá của seller")
public class SellerAuctionController {

    static final String LEGACY_DISABLED =
            "Sellers no longer create, edit or cancel auctions directly. Submit a consignment request instead";

    private final SellerAuctionService sellerAuctionService;

    /**
     * v0.8 (mục 2, 5): Seller không tự lập phiên; phiên do AUCTION tạo sau khi Seller đồng ý báo giá và trả phí ký gửi.
     * Các API tạo/sửa/hủy phiên của Seller tắt mặc định (quyết định 22/11/2026), bật lại bằng cấu hình nếu cần.
     */
    @Value("${app.auction.seller-legacy-write-enabled:false}")
    private boolean legacyWriteEnabled;

    public SellerAuctionController(SellerAuctionService sellerAuctionService) {
        this.sellerAuctionService = sellerAuctionService;
    }

    private void requireLegacyWrite() {
        if (!legacyWriteEnabled) {
            throw new ApiException(HttpStatus.GONE, LEGACY_DISABLED);
        }
    }

    @Operation(summary = "Act-01 & Act-02: Danh sách auction của seller — tìm kiếm, lọc theo tab/status, sắp xếp, phân trang",
            description = "tab: ALL|LIVE|UPCOMING|DRAFT|ENDED|CANCELLED. sort: UPCOMING_TIME (sớm nhất trước) hoặc ADDED_TIME (mới tạo trước). page bắt đầu từ 1.")
    @GetMapping({"/my_auction_list", "/seller/auctions", "/my_auctions"})
    public SellerAuctionListResponse myAuctions(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) String tab,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size) {
        if (user == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        return sellerAuctionService.listMyAuctions(user.userId(), tab, status, sort, search, page, size);
    }

    @Operation(summary = "Act-04: Thống kê các Auction gồm Total auctions, Live now, Upcoming, Drafts, Ended...",
            description = "Trả về số liệu thống kê cho các thẻ summary và badge count trên các tab của seller.")
    @GetMapping({"/my_auction_summary", "/seller/summary"})
    public SellerAuctionSummaryResponse mySummary(
            @AuthenticationPrincipal AuthenticatedUser user) {
        if (user == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        return sellerAuctionService.getMyAuctionSummary(user.userId());
    }

    @Operation(summary = "[Đã tắt theo v0.8] Act-03: Tạo auction mới cho sản phẩm trong inventory của seller",
            description = "Trạng thái khởi tạo: DRAFT (Lưu nháp) hoặc SCHEDULED (Lên lịch xuất bản). Yêu cầu sản phẩm thuộc kho của seller.")
    @PostMapping({"/create_auction", "/auction_create"})
    public ResponseEntity<SellerAuctionResponse> createAuction(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody CreateAuctionRequest body) {
        if (user == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        requireLegacyWrite();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(sellerAuctionService.createAuction(user.userId(), body));
    }

    @Operation(summary = "Xem chi tiết một auction",
            description = "Khách xem phiên đã công khai và hình ảnh; lịch sử đặt giá chỉ trả khi đã đăng nhập.")
    @GetMapping({"/{auctionId}/detail", "/detail/{auctionId}"})
    public SellerAuctionResponse auctionDetail(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable String auctionId) {
        return sellerAuctionService.getAuctionDetail(user != null ? user.userId() : null, parseAuctionId(auctionId));
    }

    @Operation(summary = "[Đã tắt theo v0.8] Cập nhật auction của seller",
            description = "Chỉ cho phép cập nhật khi auction còn ở trạng thái DRAFT hoặc SCHEDULED (chưa bắt đầu).")
    @PutMapping({"/update_auction/{auctionId}", "/auction_update/{auctionId}"})
    public SellerAuctionResponse updateAuction(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable String auctionId,
            @Valid @RequestBody UpdateAuctionRequest body) {
        if (user == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        requireLegacyWrite();
        return sellerAuctionService.updateAuction(user.userId(), parseAuctionId(auctionId), body);
    }

    @Operation(summary = "[Đã tắt theo v0.8] Hủy auction của seller",
            description = "Hủy phiên đấu giá khi còn ở trạng thái DRAFT hoặc SCHEDULED, hoặc chưa có bid hợp lệ nào. "
                    + "Body { reason (bắt buộc, ≤ 500 ký tự), evidence (tuỳ chọn, ≤ 10 URL) }; thiếu reason trả 400. Ghi audit AUCTION_CANCELLED.")
    @PatchMapping({"/cancel_auction/{auctionId}", "/auction_cancel/{auctionId}"})
    public SellerAuctionResponse cancelAuction(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable String auctionId,
            @RequestBody(required = false) CancelAuctionRequest body) {
        if (user == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        requireLegacyWrite();
        String reason = body != null ? body.reason() : null;
        List<String> evidence = body != null ? body.evidence() : null;
        return sellerAuctionService.cancelAuction(user.userId(), parseAuctionId(auctionId), reason, evidence);
    }

    private Long parseAuctionId(String rawId) {
        if (rawId == null || rawId.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid auctionId");
        }
        String clean = rawId.replaceAll("(?i)^AUC-?", "").trim();
        try {
            return Long.parseLong(clean);
        } catch (NumberFormatException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid auctionId format");
        }
    }
}
