package com.nexus.backend.auction.controller;

import com.nexus.backend.auction.dto.response.AuctionListResponse;
import com.nexus.backend.auction.dto.response.AuctionPriceRangeResponse;
import com.nexus.backend.auction.dto.response.AuctionTabCountsResponse;
import com.nexus.backend.auction.service.AuctionQueryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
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
    public AuctionListResponse list(@RequestParam(name = "tab", required = false) String tab,
                                    @RequestParam(name = "keyword", required = false) String keyword,
                                    @RequestParam(name = "category_id", required = false) String categoryId,
                                    @RequestParam(name = "min_price", required = false) BigDecimal minPrice,
                                    @RequestParam(name = "max_price", required = false) BigDecimal maxPrice,
                                    @RequestParam(name = "condition", required = false) String condition,
                                    @RequestParam(name = "sort", required = false) String sort,
                                    @RequestParam(name = "page", defaultValue = "1") int page,
                                    @RequestParam(name = "page_size", defaultValue = "12") int pageSize) {
        return auctionQueryService.listAuctions(tab, keyword, categoryId, minPrice, maxPrice, condition, sort, page, pageSize);
    }

    @Operation(summary = "Số lot của từng tab (Live Now / Ending Soon / Upcoming / Most Popular / Ended) theo bộ lọc (không cần đăng nhập)",
            description = "Act-03: nhận cùng bộ filter với /auction_list (keyword, category_id, min_price, max_price, condition). "
                    + "Ending Soon = đang đấu giá và kết thúc trong 1 giờ tới; Upcoming = sắp diễn ra (SCHEDULED).")
    @GetMapping("/auction_tabs")
    public AuctionTabCountsResponse tabs(@RequestParam(name = "keyword", required = false) String keyword,
                                         @RequestParam(name = "category_id", required = false) String categoryId,
                                         @RequestParam(name = "min_price", required = false) BigDecimal minPrice,
                                         @RequestParam(name = "max_price", required = false) BigDecimal maxPrice,
                                         @RequestParam(name = "condition", required = false) String condition) {
        return auctionQueryService.countTabs(keyword, categoryId, minPrice, maxPrice, condition);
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
}
