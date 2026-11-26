package com.nexus.backend.auction.repository;

import com.nexus.backend.auction.dto.request.AuctionListFilter;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/** Fragment truy vấn động cho trang Live Auctions, được ghép vào {@link AuctionRepository}. */
public interface AuctionListQueryRepository {

    /** Một dòng kết quả: id auction + giá hiện tại (bid VALID cao nhất, chưa có bid thì = giá khởi điểm) + số bid. */
    record ListRow(Long auctionId, BigDecimal currentPrice, long bidCount) {
    }

    record ListPage(List<ListRow> rows, long total) {
    }

    /** Số lot của từng tab sau khi áp cùng bộ lọc (trừ tab). */
    record TabCounts(long liveNow, long endingSoon, long upcoming, long mostPopular, long ended) {
    }

    /** Giá hiện tại thấp nhất / cao nhất trong các lot khớp bộ lọc; null khi không có lot nào. */
    record PriceRange(BigDecimal minPrice, BigDecimal maxPrice, long total) {
    }

    /** Chữ để tìm kiếm (BM25 + fuzzy) của một lot: tên, hãng, danh mục, mô tả sản phẩm. */
    record SearchDoc(Long auctionId, String productName, String productBranch, String categoryName, String description) {
    }

    /** Mọi lot người mua được thấy (cùng điều kiện trạng thái với tab = null), kèm chữ để chấm điểm tìm kiếm. */
    List<SearchDoc> searchDocs();

    /** Lọc + sắp xếp + phân trang ngay trong DB; {@code now} là mốc thời gian để tính tab Ending Soon. */
    ListPage searchLiveAuctions(AuctionListFilter filter, OffsetDateTime now);

    /** Act-03: đếm lot cho các tab Live Now / Ending Soon / Upcoming / Most Popular / Ended; {@code filter.tab()} bị bỏ qua. */
    TabCounts countByTab(AuctionListFilter filter, OffsetDateTime now);

    /** Act-03: phạm vi giá có thể đấu của các lot khớp bộ lọc; {@code filter.minPrice()/maxPrice()} bị bỏ qua. */
    PriceRange priceRange(AuctionListFilter filter, OffsetDateTime now);

    /**
     * Trang chủ Buyer (Trending Lots): {@code limit} lot ACTIVE có Trending Score cao nhất, điểm cao trước.
     * Trending Score = 40% Bid Activity + 30% View Count + 20% Watchlist Adds + 10% Recent Growth
     * (mỗi thành phần được chuẩn hoá về 0..1 so với lot cao nhất). {@code currentPrice}/{@code bidCount} là tổng, không theo cửa sổ.
     */
    List<ListRow> searchTrending(int limit);
}
