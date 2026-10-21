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
