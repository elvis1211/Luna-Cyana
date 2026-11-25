package com.nexus.backend.auction.dto.request;

import java.math.BigDecimal;
import java.util.List;

/**
 * Bộ lọc đã kiểm tra hợp lệ của GET /auction/auction_list.
 * Các trường null = không lọc theo trường đó.
 *
 * @param keywords Act-02: các từ khoá (đã tách theo khoảng trắng, viết thường, bỏ trùng); rỗng = không tìm kiếm.
 *                 Lot phải khớp TẤT CẢ từ khoá, mỗi từ khớp ít nhất một trong: tên, hãng, danh mục, mô tả, mã lot.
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

    /** Các tab trên trang Live Auctions. */
    public enum Tab {
        LIVE_NOW, ENDING_SOON, UPCOMING, MOST_POPULAR, ENDED, UNSOLD
    }

    public enum Sort {
        ENDING_SOONEST, NEWLY_LISTED, PRICE_DESC, PRICE_ASC, MOST_BIDS
    }

    /** Tình trạng lot; DB lưu dạng chữ tự do ("Very Good", "very_good"...) nên so khớp sau khi chuẩn hoá. */
    public enum Condition {
        EXCELLENT, VERY_GOOD, GOOD
    }
}
