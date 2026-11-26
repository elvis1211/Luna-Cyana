package com.nexus.backend.auction.dto.request;

import java.math.BigDecimal;
import java.util.List;

/**
 * Bộ lọc đã kiểm tra hợp lệ của GET /auction/auction_list.
 * Các trường null = không lọc theo trường đó.
 *
 * @param keywords Act-02: các từ khoá (đã tách theo khoảng trắng, viết thường, bỏ trùng); rỗng = không tìm kiếm.
 *                 AuctionQueryServiceImpl chấm điểm BM25 + fuzzy (TextSearch) trước, rồi thay bằng onlyAuctionIds;
 *                 nếu tới repository vẫn còn keywords thì lọc LIKE: lot phải khớp TẤT CẢ từ khoá.
 */
public record AuctionListFilter(
        Tab tab,
        List<String> keywords,
        Long categoryId,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        Condition condition,
        Sort sort,
        int page,
        int pageSize,
        Long sellerId,
        /* Chỉ các phiên này (trang Đang theo dõi của Buyer); null = không giới hạn */
        List<Long> onlyAuctionIds,
        /* PREMIUM / ONLINE; null = mọi loại */
        String serviceType) {

    /** Bộ lọc không giới hạn người bán (giữ chữ ký cũ). */
    public AuctionListFilter(Tab tab, List<String> keywords, Long categoryId, BigDecimal minPrice, BigDecimal maxPrice,
                             Condition condition, Sort sort, int page, int pageSize) {
        this(tab, keywords, categoryId, minPrice, maxPrice, condition, sort, page, pageSize, null, null, null);
    }

    /** Act-03 /auction_tabs: đếm cho mọi tab nên bỏ điều kiện tab. */
    public AuctionListFilter withoutTab() {
        return new AuctionListFilter(null, keywords, categoryId, minPrice, maxPrice, condition, sort, page, pageSize, sellerId, onlyAuctionIds, serviceType);
    }

    /** Act-03 /auction_price_range: khoảng giá phải tính trước khi người dùng chọn giá, nên bỏ min/max. */
    public AuctionListFilter withoutPrice() {
        return new AuctionListFilter(tab, keywords, categoryId, null, null, condition, sort, page, pageSize, sellerId, onlyAuctionIds, serviceType);
    }

    /** Sau khi chấm điểm BM25: bỏ keywords, chỉ giữ các lot đã khớp. */
    public AuctionListFilter withMatchedIds(List<Long> matchedIds) {
        return new AuctionListFilter(tab, List.of(), categoryId, minPrice, maxPrice, condition, sort, page, pageSize, sellerId, matchedIds, serviceType);
    }

    public AuctionListFilter withPage(int newPage, int newPageSize) {
        return new AuctionListFilter(tab, keywords, categoryId, minPrice, maxPrice, condition, sort, newPage, newPageSize, sellerId, onlyAuctionIds, serviceType);
    }

    /** Các tab trên trang Live Auctions. */
    public enum Tab {
        LIVE_NOW, ENDING_SOON, UPCOMING, MOST_POPULAR, ENDED, UNSOLD
    }

    public enum Sort {
        ENDING_SOONEST, NEWLY_LISTED, PRICE_DESC, PRICE_ASC, MOST_BIDS,
        /** Độ liên quan BM25 với từ khoá (mặc định khi có keyword); không có keyword thì như ENDING_SOONEST. */
        RELEVANCE
    }

    /** Tình trạng lot; DB lưu dạng chữ tự do ("Very Good", "very_good"...) nên so khớp sau khi chuẩn hoá. */
    public enum Condition {
        EXCELLENT, VERY_GOOD, GOOD
    }
}
