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

    /** Lọc + sắp xếp + phân trang ngay trong DB; {@code now} là mốc thời gian để tính tab Ending Soon. */
    ListPage searchLiveAuctions(AuctionListFilter filter, OffsetDateTime now);

    /** Act-03: đếm lot cho các tab Live Now / Ending Soon / Upcoming / Most Popular / Ended; {@code filter.tab()} bị bỏ qua. */
    TabCounts countByTab(AuctionListFilter filter, OffsetDateTime now);

    /** Act-03: phạm vi giá có thể đấu của các lot khớp bộ lọc; {@code filter.minPrice()/maxPrice()} bị bỏ qua. */
    PriceRange priceRange(AuctionListFilter filter, OffsetDateTime now);
}
