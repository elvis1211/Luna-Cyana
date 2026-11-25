package com.nexus.backend.watchlist;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.auction.dto.response.AuctionListItemResponse;
import com.nexus.backend.auction.dto.response.AuctionListResponse;
import com.nexus.backend.auction.service.AuctionQueryService;
import com.nexus.backend.common.util.PublicId;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** Trang Đang theo dõi của Buyer và cờ is_watchlisted trên thẻ lot. */
@SpringBootTest
@Transactional
class WatchlistListIntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private AuctionQueryService auctions;

    private long buyer;
    private long otherBuyer;
    private long live;
    private long upcoming;
    private long notWatched;
    private String tag;

    @BeforeEach
    void setUp() {
        tag = "watch-" + UUID.randomUUID();
        buyer = user();
        otherBuyer = user();
        live = auction("ACTIVE");
        upcoming = auction("SCHEDULED");
        notWatched = auction("ACTIVE");
        long draft = auction("DRAFT");
        for (long a : new long[] {live, upcoming, draft}) {
            jdbc.update("insert into trading.watchlist (user_id, auction_id) values (?, ?)", buyer, a);
        }
        jdbc.update("insert into trading.watchlist (user_id, auction_id) values (?, ?)", otherBuyer, notWatched);
    }

    private long user() {
        String name = "zq-watch-" + UUID.randomUUID().toString().substring(0, 12);
        return jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
    }

    private long auction(String status) {
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                select min(category_id), ?, 1000000, 'ACTIVE', 'APPROVED', 'CONSIGNMENT' from catalog.category returning product_id""",
                Long.class, tag + "-" + UUID.randomUUID());
        return jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, start_price, bid_increment, status)
                values (?, now() + interval '1 hour', now() + interval '1 day', 1000000, 50000, ?) returning auction_id""",
                Long.class, product, status);
    }

    private static String id(long auction) {
        return PublicId.format(PublicId.AUCTION, auction);
    }

    @Test
    @DisplayName("Danh sách theo dõi: chỉ phiên của chính người mua, bỏ phiên chưa duyệt, lọc được theo trạng thái")
    void listsOnlyOwnVisibleWatchedAuctions() {
        AuctionListResponse all = auctions.watchlist(buyer, null, 1, 12);
        assertEquals(2, all.total());
        assertEquals(java.util.Set.of(id(live), id(upcoming)),
                all.items().stream().map(AuctionListItemResponse::auctionId).collect(java.util.stream.Collectors.toSet()));
        assertTrue(all.items().stream().allMatch(AuctionListItemResponse::isWatchlisted));

        AuctionListResponse liveOnly = auctions.watchlist(buyer, "LIVE_NOW", 1, 12);
        assertEquals(1, liveOnly.total());
        assertEquals(id(live), liveOnly.items().get(0).auctionId());

        assertEquals(0, auctions.watchlist(user(), null, 1, 12).total(), "chưa theo dõi gì thì trống");
    }

    @Test
    @DisplayName("Thẻ lot ở danh sách đấu giá có is_watchlisted đúng theo người xem; khách luôn false")
    void listMarksWatchedForViewer() {
        AuctionListResponse raw = auctions.listAuctions("LIVE_NOW", tag, null, null, null, null, null, 1, 50);
        assertEquals(2, raw.total());
        AuctionListResponse forBuyer = auctions.markWatched(raw, buyer);
        for (AuctionListItemResponse i : forBuyer.items()) {
            assertEquals(i.auctionId().equals(id(live)), i.isWatchlisted(), i.auctionId());
        }
        assertFalse(auctions.markWatched(raw, null).items().stream().anyMatch(AuctionListItemResponse::isWatchlisted));
    }
}
