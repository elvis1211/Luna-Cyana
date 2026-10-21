package com.nexus.backend.auction.dto.request;

import java.math.BigDecimal;

/**
 * Bộ lọc đã kiểm tra hợp lệ của GET /auction/auction_list.
 * Các trường null = không lọc theo trường đó.
 */
public record AuctionListFilter(
        Tab tab,
        String keyword,
        Long categoryId,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        Condition condition,
        Sort sort,
        int page,
        int pageSize) {

    /** Các tab trên trang Live Auctions. */
    public enum Tab {
        LIVE_NOW, ENDING_SOON, UPCOMING, MOST_POPULAR, ENDED
    }

    public enum Sort {
        ENDING_SOONEST, NEWLY_LISTED, PRICE_DESC, PRICE_ASC, MOST_BIDS
    }

    /** Tình trạng lot; DB lưu dạng chữ tự do ("Very Good", "very_good"...) nên so khớp sau khi chuẩn hoá. */
    public enum Condition {
        EXCELLENT, VERY_GOOD, GOOD
    }
}
