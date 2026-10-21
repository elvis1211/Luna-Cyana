package com.nexus.backend.auction.controller;

import com.nexus.backend.auction.dto.response.AuctionListResponse;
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
}
