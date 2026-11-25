package com.nexus.backend.auction.service;

import com.nexus.backend.auction.dto.response.AuctionDetailResponse;
import com.nexus.backend.auction.dto.response.AuctionListResponse;
import com.nexus.backend.auction.dto.response.AuctionPriceRangeResponse;
import com.nexus.backend.auction.dto.response.AuctionTabCountsResponse;
import com.nexus.backend.auction.dto.response.HomeStatsResponse;
import com.nexus.backend.auction.dto.response.RecentResultsResponse;
import java.math.BigDecimal;

/** Các API đọc auction phía người mua. */
public interface AuctionQueryService {

    /**
     * Danh sách lot trên trang Live Auctions; tham số null/rỗng = không lọc.
     * Act-02 (search lot đang đấu giá): keyword + tab=LIVE_NOW; keyword khớp tên, hãng, danh mục, mô tả hoặc mã lot.
     * Act-03 (filter): tab LIVE_NOW / ENDING_SOON / UPCOMING, category_id, min_price / max_price theo giá hiện tại.
     */
    default AuctionListResponse listAuctions(String tab, String keyword, String categoryId,
                                             BigDecimal minPrice, BigDecimal maxPrice, String condition,
                                             String sort, int page, int pageSize) {
        return listAuctions(tab, keyword, categoryId, minPrice, maxPrice, condition, sort, page, pageSize, null);
    }

    /** Như trên, thêm seller_id (USR-007 hoặc 7): chỉ lot của người bán đó (trang cửa hàng). */
    default AuctionListResponse listAuctions(String tab, String keyword, String categoryId,
                                             BigDecimal minPrice, BigDecimal maxPrice, String condition,
                                             String sort, int page, int pageSize, String sellerId) {
        return listAuctions(tab, keyword, categoryId, minPrice, maxPrice, condition, sort, page, pageSize, sellerId, null);
    }

    /** Thêm service_type: PREMIUM (hàng lưu kho Luna Cyana) / ONLINE; null = mọi loại */
    AuctionListResponse listAuctions(String tab, String keyword, String categoryId,
                                     BigDecimal minPrice, BigDecimal maxPrice, String condition,
                                     String sort, int page, int pageSize, String sellerId, String serviceType);

    /** Đặt cờ is_watchlisted theo người xem (null = khách, giữ nguyên false). */
    AuctionListResponse markWatched(AuctionListResponse response, Long viewerId);

    /** Trang Đang theo dõi của Buyer: các phiên đã bấm theo dõi, lọc theo tab (null = mọi trạng thái công khai). */
    AuctionListResponse watchlist(Long userId, String tab, int page, int pageSize);

    /** Act-03: số lot của từng tab, áp cùng bộ lọc với {@link #listAuctions} (không có tab/sort/phân trang). */
    default AuctionTabCountsResponse countTabs(String keyword, String categoryId,
                                               BigDecimal minPrice, BigDecimal maxPrice, String condition) {
        return countTabs(keyword, categoryId, minPrice, maxPrice, condition, null);
    }

    AuctionTabCountsResponse countTabs(String keyword, String categoryId,
                                       BigDecimal minPrice, BigDecimal maxPrice, String condition, String serviceType);

    /** Act-03: giá hiện tại thấp nhất / cao nhất có thể đấu trong tab + bộ lọc đang chọn (không tính min/max price). */
    AuctionPriceRangeResponse priceRange(String tab, String keyword, String categoryId, String condition);

    /** Trang chủ Buyer: {@code limit} lot đã bán gần nhất (có giá búa), mới chốt trước. */
    RecentResultsResponse recentResults(int limit);

    /** Chi tiết một auction cho người mua; auctionId dạng "AUC-007" hoặc "7". Không có / đang DRAFT -> 404. */
    AuctionDetailResponse auctionDetail(String auctionId);

    /** Trang chủ Buyer: tổng giá búa, số lot đã bán, số người đã từng đặt bid hợp lệ. */
    HomeStatsResponse homeStats();

    /** Trang chủ Buyer (Trending Lots): {@code limit} lot ACTIVE có Trending Score cao nhất. limit 1–12, ngoài khoảng -> 400. */
    AuctionListResponse trendingLots(int limit);

    /** Ghi nhận người dùng vừa mở trang lot (tín hiệu View Count). auctionId dạng "AUC-007" hoặc "7"; không có / đang DRAFT -> 404. */
    void recordView(Long userId, String auctionId);
}
