package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.*;
import com.nexus.backend.auction.service.StaffAuctionDashboardService;
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@Transactional
class StaffAuctionDashboardIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired StaffAuctionDashboardService dashboard;
    @Autowired BidPlacementService bids;

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"5", "10", "7.5"})
    void dashboardAndBidApiUseTheSamePolicyAfterPricesChange(String percent) {
        check(percent == null ? null : new BigDecimal(percent), true);
    }

    @Test
    void legacyAuctionWithoutBidsUsesTheOpeningPrice() { check(null, false); }

    @Test
    @SuppressWarnings("unchecked")
    void flagsBidThatJumpsAtLeastFiftyPercentOverThePreviousPrice() {
        long first = user();
        long spiker = user();
        long product = jdbc.queryForObject("insert into catalog.product(category_id,product_name,price) values ((select min(category_id) from catalog.category),'Anomaly test lot',1000000) returning product_id", Long.class);
        long auction = jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,start_price,bid_increment,bid_increment_percent,status) values (?,now()-interval '2 hour',now()+interval '1 day',1000000,50000,5,'ACTIVE') returning auction_id", Long.class, product);
        // 1.000.000 -> 1.050.000 (+5%, bình thường) -> 2.000.000 (+90%, bất thường) từ tài khoản mới tạo
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount,bid_time,status) values (?,?,1050000,now()-interval '30 minutes','VALID')", first, auction);
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount,bid_time,status) values (?,?,2000000,now()-interval '10 minutes','VALID')", spiker, auction);
        // Lượt bid đã rút không tính
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount,bid_time,status) values (?,?,9000000,now()-interval '5 minutes','RETRACTED')", first, auction);

        var response = dashboard.get("TODAY");
        var alerts = ((List<Map<String, Object>>) response.get("anomalies")).stream()
                .filter(a -> String.valueOf(auction).equals(a.get("auction_id"))).toList();
        assertEquals(1, alerts.size(), "only the +90% bid is flagged: " + alerts);
        var alert = alerts.getFirst();
        assertEquals(0, new BigDecimal("1050000").compareTo((BigDecimal) alert.get("price_from")));
        assertEquals(0, new BigDecimal("2000000").compareTo((BigDecimal) alert.get("price_to")));
        assertEquals(0, new BigDecimal("0.9048").compareTo((BigDecimal) alert.get("spike_ratio")));
        assertEquals("Bidder-2", alert.get("bidder_alias"));
        assertEquals(Boolean.TRUE, alert.get("new_account"));
        assertTrue(((String) alert.get("bidder_note")).startsWith("Tài khoản mới tạo"), (String) alert.get("bidder_note"));
        assertNotNull(response.get("anomaly"));
        assertFalse(((List<?>) response.get("unavailable_fields")).contains("anomaly"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void normalBidStepsAreNotFlagged() {
        long buyer = user();
        long product = jdbc.queryForObject("insert into catalog.product(category_id,product_name,price) values ((select min(category_id) from catalog.category),'Normal steps lot',1000000) returning product_id", Long.class);
        long auction = jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,start_price,bid_increment,bid_increment_percent,status) values (?,now()-interval '2 hour',now()+interval '1 day',1000000,50000,5,'ACTIVE') returning auction_id", Long.class, product);
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount,bid_time,status) values (?,?,1050000,now()-interval '20 minutes','VALID')", buyer, auction);
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount,bid_time,status) values (?,?,1400000,now()-interval '10 minutes','VALID')", buyer, auction);
        var alerts = (List<Map<String, Object>>) dashboard.get("TODAY").get("anomalies");
        assertTrue(alerts.stream().noneMatch(a -> String.valueOf(auction).equals(a.get("auction_id"))), "+33% stays under the 50% threshold");
    }

    private long user() {
        String name = UUID.randomUUID().toString();
        return jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?,'x',?) returning user_id", Long.class, name, name + "@example.test");
    }

    @SuppressWarnings("unchecked")
    private void check(BigDecimal percent, boolean withBid) {
        String name = UUID.randomUUID().toString();
        long buyer = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?,'x',?) returning user_id", Long.class, name, name + "@example.test");
        long product = jdbc.queryForObject("insert into catalog.product(category_id,product_name,price) values ((select min(category_id) from catalog.category),'Dashboard policy test',1020000000) returning product_id", Long.class);
        long auction = jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,start_price,bid_increment,bid_increment_percent,status) values (?,now()-interval '1 hour',now()+interval '1 day',1020000000,51000000,?,'ACTIVE') returning auction_id", Long.class, product, percent);
        if (withBid) {
            jdbc.update("insert into commerce.wallet(user_id,balance,held_balance) values (?,0,102000000)", buyer);
            jdbc.update("insert into auction.auction_deposit(auction_id,user_id,required_amount,status,paid_at) values (?,?,102000000,'LOCKED',now()-interval '30 minutes')", auction, buyer);
            jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount,status) values (?,?,1530000000,'VALID')", buyer, auction);
        }
        var next = bids.nextMinimum(PublicId.format(PublicId.AUCTION, auction));
        var sessions = (List<Map<String, Object>>) dashboard.get("TODAY").get("live_sessions");
        var row = sessions.stream().filter(s -> String.valueOf(auction).equals(s.get("auction_id"))).findFirst().orElseThrow();
        assertEquals(0, next.bidIncrement().compareTo((BigDecimal) row.get("bid_increment")),
                "dashboard increment " + row.get("bid_increment") + " differs from bidding API " + next.bidIncrement());
        assertEquals(next.currentPrice(), row.get("current_price"));
    }
}
