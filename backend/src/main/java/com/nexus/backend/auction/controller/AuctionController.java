package com.nexus.backend.auction.controller;

import com.nexus.backend.auction.dto.response.AuctionDetailResponse;
import com.nexus.backend.auction.dto.response.AuctionListResponse;
import com.nexus.backend.auction.dto.response.AuctionPriceRangeResponse;
import com.nexus.backend.auction.dto.response.AuctionTabCountsResponse;
import com.nexus.backend.auction.dto.response.HomeStatsResponse;
import com.nexus.backend.auction.dto.response.RecentResultsResponse;
import com.nexus.backend.auction.service.AuctionQueryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.nexus.backend.common.security.AuthenticatedUser;
import java.math.BigDecimal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/auction — phần phục vụ người mua (trang Live Auctions). */
@RestController
@RequestMapping("/api/v1/auction")
@Tag(name = "Auction", description = "Danh sách phiên đấu giá cho người mua")
public class AuctionController {

    private final AuctionQueryService auctionQueryService;

    public AuctionController(AuctionQueryService auctionQueryService) {
        this.auctionQueryService = auctionQueryService;
    }

    @Operation(summary = "Danh sách lot đấu giá: lọc theo tab/keyword/danh mục/giá/tình trạng, sắp xếp, phân trang (không cần đăng nhập)",
            description = "Act-02 search: keyword (≤100 ký tự) tách theo khoảng trắng, lot phải khớp mọi từ trong tên, hãng, "
                    + "danh mục, mô tả hoặc mã lot (AUC-007 / #007 / 7). Lot đang đấu giá: tab=LIVE_NOW.")
    @GetMapping("/auction_list")
    public AuctionListResponse list(@AuthenticationPrincipal AuthenticatedUser viewer,
                                    @RequestParam(name = "tab", required = false) String tab,
                                    @RequestParam(name = "keyword", required = false) String keyword,
                                    @RequestParam(name = "category_id", required = false) String categoryId,
                                    @RequestParam(name = "min_price", required = false) BigDecimal minPrice,
                                    @RequestParam(name = "max_price", required = false) BigDecimal maxPrice,
                                    @RequestParam(name = "condition", required = false) String condition,
                                    @RequestParam(name = "sort", required = false) String sort,
                                    @RequestParam(name = "page", defaultValue = "1") int page,
                                    @RequestParam(name = "page_size", defaultValue = "12") int pageSize,
                                    @RequestParam(name = "seller_id", required = false) String sellerId,
                                    @RequestParam(name = "service_type", required = false) String serviceType) {
        return auctionQueryService.markWatched(
                auctionQueryService.listAuctions(tab, keyword, categoryId, minPrice, maxPrice, condition, sort, page, pageSize, sellerId, serviceType),
                viewer == null ? null : viewer.userId());
    }

    @Operation(summary = "Số lot của từng tab (Live Now / Ending Soon / Upcoming / Most Popular / Ended) theo bộ lọc (không cần đăng nhập)",
            description = "Act-03: nhận cùng bộ filter với /auction_list (keyword, category_id, min_price, max_price, condition). "
                    + "Ending Soon = đang đấu giá và kết thúc trong 1 giờ tới; Upcoming = sắp diễn ra (SCHEDULED).")
    @GetMapping("/auction_tabs")
    public AuctionTabCountsResponse tabs(@RequestParam(name = "keyword", required = false) String keyword,
                                         @RequestParam(name = "category_id", required = false) String categoryId,
                                         @RequestParam(name = "min_price", required = false) BigDecimal minPrice,
                                         @RequestParam(name = "max_price", required = false) BigDecimal maxPrice,
                                         @RequestParam(name = "condition", required = false) String condition,
                                         @RequestParam(name = "service_type", required = false) String serviceType) {
        return auctionQueryService.countTabs(keyword, categoryId, minPrice, maxPrice, condition, serviceType);
    }

    @Operation(summary = "Phạm vi giá có thể đấu (giá hiện tại thấp nhất / cao nhất) theo tab + bộ lọc (không cần đăng nhập)",
            description = "Act-03: dùng làm cận cho bộ lọc min_price / max_price. Giá hiện tại = bid hợp lệ cao nhất, "
                    + "chưa có bid thì = giá khởi điểm. Không có lot nào khớp -> min_price/max_price = null.")
    @GetMapping("/auction_price_range")
    public AuctionPriceRangeResponse priceRange(@RequestParam(name = "tab", required = false) String tab,
                                                @RequestParam(name = "keyword", required = false) String keyword,
                                                @RequestParam(name = "category_id", required = false) String categoryId,
                                                @RequestParam(name = "condition", required = false) String condition) {
        return auctionQueryService.priceRange(tab, keyword, categoryId, condition);
    }

    @Operation(summary = "Trang chủ Buyer: các lot đã bán gần nhất (Recently Realized Sales)",
            description = "Phiên ENDED đã có giá búa, mới chốt trước. limit 1–12 (mặc định 4); ngoài khoảng -> 400.")
    @GetMapping("/recent_results")
    public RecentResultsResponse recentResults(@RequestParam(name = "limit", defaultValue = "4") int limit) {
        return auctionQueryService.recentResults(limit);
    }

    @Operation(summary = "Trang chủ Buyer: các lot đang LIVE đang thịnh hành (Trending Lots), không cần đăng nhập",
            description = "Trending Score = 40% Bid Activity + 30% View Count + 20% Watchlist Adds + 10% Recent Growth "
                    + "(tính trên 7 ngày gần nhất). limit 1–12 (mặc định 6); ngoài khoảng -> 400. "
                    + "Body cùng dạng /auction_list, items đã sắp theo điểm giảm dần.")
    @GetMapping("/trending_lots")
    public AuctionListResponse trendingLots(@AuthenticationPrincipal AuthenticatedUser viewer,
                                            @RequestParam(name = "limit", defaultValue = "6") int limit) {
        return auctionQueryService.markWatched(auctionQueryService.trendingLots(limit), viewer == null ? null : viewer.userId());
    }

    @Operation(summary = "Ghi nhận lượt xem lot (tín hiệu View Count cho Trending Lots)",
            description = "FE gọi 1 lần khi mở trang lot. Cùng user mở lại trong 30 phút chỉ tính 1 lượt. "
                    + "Auction không tồn tại hoặc đang DRAFT -> 404.")
    @PostMapping("/{auctionId}/view")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void recordView(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String auctionId) {
        auctionQueryService.recordView(user.userId(), auctionId);
    }

    @Operation(summary = "Chi tiết một auction cho người mua (trang chủ Featured Auction, trang lot)",
            description = "auctionId dạng AUC-007 hoặc 7. current_price = bid hợp lệ cao nhất, chưa có bid thì = giá khởi điểm; "
                    + "phiên ENDED thì = giá búa. Không tồn tại hoặc đang DRAFT -> 404.")
    @GetMapping("/auction_detail/{auctionId}")
    public AuctionDetailResponse detail(@PathVariable String auctionId) {
        return auctionQueryService.auctionDetail(auctionId);
    }

    @Operation(summary = "Trang chủ Buyer: số liệu thanh thống kê",
            description = "lifetime_sales_volume = tổng giá búa các phiên ENDED; realized_lots = số phiên đó; "
                    + "collectors = số người đã có ít nhất 1 bid hợp lệ.")
    @GetMapping("/home_stats")
    public HomeStatsResponse homeStats() {
        return auctionQueryService.homeStats();
    }
}
