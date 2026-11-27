package com.nexus.backend.bid;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.nexus.backend.auction.service.AuctionAntiSniping;
import com.nexus.backend.auction.service.AuctionBidLock;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.autobid.service.AutoBidEngine;
import com.nexus.backend.bid.dto.request.PlaceBidRequest;
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.bid.service.impl.BidPlacementServiceImpl;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

/** Requires an isolated PostgreSQL database; never falls back to the developer database. */
@EnabledIfEnvironmentVariable(named = "AUCTION_TEST_DB_URL", matches = ".+")
@SpringBootTest(classes = BidPolicyIntegrationTest.TestApp.class, webEnvironment = SpringBootTest.WebEnvironment.NONE,
        properties = {"spring.profiles.active=auction-policy-test", "spring.datasource.url=${AUCTION_TEST_DB_URL}",
                "spring.datasource.username=${SPRING_DATASOURCE_USERNAME:postgres}", "spring.datasource.password=${SPRING_DATASOURCE_PASSWORD:}",
                "spring.jpa.hibernate.ddl-auto=validate"})
class BidPolicyIntegrationTest {
    @Configuration
    @EnableAutoConfiguration
    @EntityScan("com.nexus.backend")
    @EnableJpaRepositories("com.nexus.backend")
    @Import({BidPlacementServiceImpl.class, AuctionBidLock.class, AuctionAntiSniping.class, AuditService.class})
    static class TestApp {}

    @Autowired JdbcTemplate jdbc;
    @Autowired BidPlacementService service;
    @Autowired TransactionTemplate tx;
    @MockitoBean AutoBidEngine autoBidEngine;
    private long auctionId;
    private long buyer;
    private OffsetDateTime originalEnd;

    @BeforeEach
    void seed() {
        String id = UUID.randomUUID().toString();
        buyer = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?, 'x', ?) returning user_id",
                Long.class, id, id + "@example.test");
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        long product = jdbc.queryForObject("insert into catalog.product(category_id,product_name,price) values (?, 'bid policy test',1020000000) returning product_id",
                Long.class, category);
        originalEnd = OffsetDateTime.now().plusMinutes(1).withNano(0);
        auctionId = jdbc.queryForObject("""
                insert into auction.auction(product_id,start_time,end_time,start_price,bid_increment,bid_increment_percent,status,extended_bidding)
                values (?, now()-interval '1 hour', ?, 1020000000,51000000,5,'ACTIVE',false) returning auction_id
                """, Long.class, product, originalEnd);
        jdbc.update("insert into auction.auction_deposit(auction_id,user_id,required_amount,status) values (?,?,102000000,'LOCKED')", auctionId, buyer);
    }

    private PlaceBidRequest request() {
        return new PlaceBidRequest(PublicId.format(PublicId.AUCTION, auctionId), new BigDecimal("1020000000"), true, false);
    }

    private OffsetDateTime end() {
        return jdbc.queryForObject("select end_time from auction.auction where auction_id=?", OffsetDateTime.class, auctionId);
    }

    private int count(String table) {
        return jdbc.queryForObject("select count(*) from " + table + " where "
                + (table.startsWith("audit") ? "target_id=?" : "auction_id=?"), Integer.class,
                table.startsWith("audit") ? PublicId.format(PublicId.AUCTION, auctionId) : auctionId);
    }

    @Test
    void concurrentRetriesCommitOneBidOneExtensionAndOneAudit() throws Exception {
        try (ExecutorService workers = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            Callable<BidPlacementService.PlaceResult> place = () -> {
                assertTrue(start.await(5, TimeUnit.SECONDS));
                return service.placeBid(buyer, request(), "same-key");
            };
            var first = workers.submit(place);
            var second = workers.submit(place);
            start.countDown();
            assertNotEquals(first.get(10, TimeUnit.SECONDS).created(), second.get(10, TimeUnit.SECONDS).created());
        }
        assertEquals(originalEnd.toInstant().plusSeconds(180), end().toInstant());
        assertEquals(1, count("trading.bid"));
        assertEquals(1, count("audit.audit_log"));
        assertEquals(0, new BigDecimal("51000000").compareTo(service.nextMinimum(request().auctionId()).bidIncrement()));
    }

    @Test
    void rollbackUndoesBidExtensionAndAuditTogether() {
        assertThrows(IllegalStateException.class, () -> tx.executeWithoutResult(status -> {
            service.placeBid(buyer, request(), "rollback-key");
            throw new IllegalStateException("simulate failure after bid");
        }));
        assertEquals(originalEnd.toInstant(), end().toInstant());
        assertEquals(0, count("trading.bid"));
        assertEquals(0, count("audit.audit_log"));
    }

    @Test
    void competingSamePriceBidsValidateUnderTheSameLock() throws Exception {
        String id = UUID.randomUUID().toString();
        long otherBuyer = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?, 'x', ?) returning user_id",
                Long.class, id, id + "@example.test");
        jdbc.update("insert into auction.auction_deposit(auction_id,user_id,required_amount,status) values (?,?,102000000,'LOCKED')", auctionId, otherBuyer);
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService workers = Executors.newFixedThreadPool(2)) {
            Future<Boolean> first = workers.submit(() -> compete(start, buyer));
            Future<Boolean> second = workers.submit(() -> compete(start, otherBuyer));
            start.countDown();
            assertNotEquals(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));
        }
        assertEquals(1, count("trading.bid"));
        assertEquals(1, count("audit.audit_log"));
        assertEquals(originalEnd.toInstant().plusSeconds(180), end().toInstant());
    }

    private boolean compete(CountDownLatch start, long userId) throws Exception {
        assertTrue(start.await(5, TimeUnit.SECONDS));
        try {
            service.placeBid(userId, request(), "bid-" + userId);
            return true;
        } catch (ApiException ex) {
            assertEquals(org.springframework.http.HttpStatus.CONFLICT, ex.getStatus());
            return false;
        }
    }

    @Test
    void bidOutsideWindowAndRejectedBidDoNotExtend() {
        jdbc.update("update auction.auction set end_time=end_time+interval '1 hour' where auction_id=?", auctionId);
        OffsetDateTime outside = end();
        service.placeBid(buyer, request(), "outside-key");
        assertEquals(outside.toInstant(), end().toInstant());
        assertEquals(0, count("audit.audit_log"));
        assertThrows(ApiException.class, () -> service.placeBid(buyer, request(), "another-key"));
        assertEquals(outside.toInstant(), end().toInstant());
        assertEquals(1, count("trading.bid"));
    }
}
