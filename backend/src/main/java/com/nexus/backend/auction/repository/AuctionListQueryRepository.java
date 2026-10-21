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

    /** Lọc + sắp xếp + phân trang ngay trong DB; {@code now} là mốc thời gian để tính tab Ending Soon. */
    ListPage searchLiveAuctions(AuctionListFilter filter, OffsetDateTime now);
}
