package com.nexus.backend.bid;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.bid.dto.request.PlaceBidRequest;
import com.nexus.backend.bid.dto.response.BuyNowResponse;
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.bid.service.BuyNowService;
import com.nexus.backend.bid.service.impl.BidPlacementServiceImpl;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.exception.CodedApiException;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;

/**
 * Mua ngay (S-27) trên PostgreSQL local, không Testcontainers. Dữ liệu được COMMIT thật vì hai thread cần thấy
 * cùng một phiên; mỗi ca tự dọn dữ liệu đã tạo ở @AfterEach.
 */
@SpringBootTest(properties = "app.auction.close-interval-ms=3600000")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class BuyNowIntegrationTest {

    private static final BigDecimal START = new BigDecimal("1000.00");
    private static final BigDecimal SPOT = new BigDecimal("5000.00");
    private static final BigDecimal DEPOSIT = new BigDecimal("500.00");

    @Autowired
    private BuyNowService buyNowService;
    @Autowired
    private BidPlacementService bidPlacementService;
    @Autowired
    private JdbcTemplate jdbc;

    private final List<Long> users = new ArrayList<>();
    private final List<Long> products = new ArrayList<>();
    private final List<Long> auctions = new ArrayList<>();
    private final List<Long> warehouses = new ArrayList<>();

    @AfterEach
    void cleanUp() {
        for (Long a : auctions) {
            jdbc.update("delete from trading.bid where auction_id = ?", a);
            jdbc.update("delete from trading.auto_bid where auction_id = ?", a);
            jdbc.update("delete from trading.cart_product where auction_id = ?", a);
            jdbc.update("delete from auction.auction_deposit where auction_id = ?", a);
            jdbc.update("delete from auction.auction where auction_id = ?", a);
        }
        for (Long p : products) {
            jdbc.update("delete from catalog.inventory where product_id = ?", p);
            jdbc.update("delete from catalog.product where product_id = ?", p);
        }
        for (Long w : warehouses) {
            jdbc.update("delete from catalog.warehouse where warehouse_id = ?", w);
        }
        for (Long u : users) {
            jdbc.update("delete from commerce.wallet_transaction where wallet_id in "
                    + "(select wallet_id from commerce.wallet where user_id = ?)", u);
            jdbc.update("delete from commerce.wallet where user_id = ?", u);
            jdbc.update("delete from identity.role_user where user_id = ?", u);
            jdbc.update("delete from identity.users where user_id = ?", u);
        }
    }

    // ------------------------------------------------------------------ dữ liệu

    private record Lot(long auctionId, long sellerId) {
        String publicId() {
            return PublicId.format(PublicId.AUCTION, auctionId);
        }
    }

    private long user() {
        String name = "zq-buynow-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject(
                "insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.test");
        users.add(id);
        return id;
    }

    /** Buyer có ví và cọc LOCKED (held_balance = cọc) trên phiên. */
    private long buyer(Lot lot) {
        long id = user();
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 10000, ?)", id, DEPOSIT);
        jdbc.update("""
                insert into auction.auction_deposit (auction_id, user_id, required_amount, status, paid_at)
                values (?, ?, ?, 'LOCKED', now())""", lot.auctionId(), id, DEPOSIT);
        return id;
    }

    private Lot lot(BigDecimal spot) {
        long seller = user();
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        long warehouse = jdbc.queryForObject("""
                insert into catalog.warehouse (warehouse_name, warehouse_address) values (?, 'Test')
                returning warehouse_id""", Long.class, "buynow-" + UUID.randomUUID());
        warehouses.add(warehouse);
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status,
                    shipping_weight_grams, shipping_length_cm, shipping_width_cm, shipping_height_cm)
                values (?, ?, 1000, 'ACTIVE', 'APPROVED', 800, 30, 20, 12) returning product_id""",
                Long.class, category, "buynow-" + UUID.randomUUID());
        products.add(product);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)",
                seller, warehouse, product);
        long auction = jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, spot_price, status)
                values (?, now() - interval '1 hour', now() + interval '1 hour', 100, ?, ?, 'ACTIVE')
                returning auction_id""", Long.class, product, START, spot);
        auctions.add(auction);
        return new Lot(auction, seller);
    }

    private Map<String, Object> auctionRow(Lot lot) {
        return jdbc.queryForMap("""
                select status, winner_id, hammer_price, closed_at, end_time, closed_by_buy_now, buy_now_idempotency_key
                from auction.auction where auction_id = ?""", lot.auctionId());
    }

    private String depositStatus(Lot lot, long userId) {
        return jdbc.queryForObject("select status from auction.auction_deposit where auction_id = ? and user_id = ?",
                String.class, lot.auctionId(), userId);
    }

    private BigDecimal held(long userId) {
        return jdbc.queryForObject("select held_balance from commerce.wallet where user_id = ?", BigDecimal.class, userId);
    }

    private static void assertStatus(HttpStatus expected, ApiException ex) {
        assertEquals(expected, ex.getStatus(), ex.getMessage());
    }

    private static <T> T get(Future<T> f) throws Exception {
        return f.get(15, TimeUnit.SECONDS);
    }

    // ------------------------------------------------------------------ AC-01, AC-02

    @Test
    @DisplayName("AC-01/AC-02: hai người bấm Mua ngay cùng lúc chỉ một người thắng; phiên kết thúc, cọc người khác được hoàn")
    void twoBuyersAtOnce() throws Exception {
        Lot lot = lot(SPOT);
        long a = buyer(lot);
        long b = buyer(lot);
        long c = buyer(lot); // người chỉ đặt cọc, không bấm Mua ngay
        CyclicBarrier start = new CyclicBarrier(2);

        List<Future<Object>> results = new ArrayList<>();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            for (long buyer : List.of(a, b)) {
                Callable<Object> task = () -> {
                    start.await(10, TimeUnit.SECONDS);
                    try {
                        return buyNowService.buyNow(buyer, lot.publicId(), "key-" + buyer);
                    } catch (ApiException ex) {
                        return ex;
                    }
                };
                results.add(pool.submit(task));
            }
            Object first = get(results.get(0));
            Object second = get(results.get(1));

            List<Object> all = List.of(first, second);
            long ok = all.stream().filter(BuyNowResponse.class::isInstance).count();
            assertEquals(1, ok, "chỉ một người Mua ngay thành công: " + all);
            ApiException loser = (ApiException) all.stream().filter(ApiException.class::isInstance).findFirst().orElseThrow();
            assertStatus(HttpStatus.GONE, loser);

            long winner = first instanceof BuyNowResponse ? a : b;
            long other = winner == a ? b : a;
            BuyNowResponse res = (BuyNowResponse) (first instanceof BuyNowResponse ? first : second);
            assertEquals(0, SPOT.compareTo(res.price()));
            assertEquals(0, DEPOSIT.compareTo(res.depositApplied()));
            assertEquals(0, SPOT.subtract(DEPOSIT).compareTo(res.remainingAmount()));

            Map<String, Object> row = auctionRow(lot);
            assertEquals("ENDED", row.get("status"));
            assertEquals(winner, ((Number) row.get("winner_id")).longValue());
            assertEquals(0, SPOT.compareTo((BigDecimal) row.get("hammer_price")));
            assertEquals(Boolean.TRUE, row.get("closed_by_buy_now"));
            assertNotNull(row.get("closed_at"));
            // Hạn thanh toán 24 giờ tính từ lúc mua (end_time = lúc chốt)
            OffsetDateTime endTime = jdbc.queryForObject("select end_time from auction.auction where auction_id = ?",
                    OffsetDateTime.class, lot.auctionId());
            assertTrue(Duration.between(endTime.toInstant(), java.time.Instant.now()).abs().toMinutes() < 1);
            assertEquals(endTime.toInstant().plus(Duration.ofHours(24)), res.paymentDueAt());
            assertEquals(Boolean.FALSE, jdbc.queryForObject("select awaiting_seller_data from auction.auction where auction_id = ?",
                    Boolean.class, lot.auctionId()), "sản phẩm đủ số đo: tính giờ ngay");

            assertEquals("HELD", depositStatus(lot, winner));
            assertEquals(0, DEPOSIT.compareTo(held(winner)), "cọc người thắng vẫn được giữ để cấn trừ");
            for (long refunded : List.of(other, c)) {
                assertEquals("REFUNDED", depositStatus(lot, refunded));
                assertEquals(0, BigDecimal.ZERO.compareTo(held(refunded)));
                assertEquals(1, jdbc.queryForObject("""
                        select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id = t.wallet_id
                        where w.user_id = ? and t.transaction_type = 'DEPOSIT_REFUND' and t.amount = ?""",
                        Long.class, refunded, DEPOSIT));
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    @DisplayName("Sản phẩm thiếu số đo đóng gói: Mua ngay thành công nhưng chưa tính giờ thanh toán (chốt 27/11/2026)")
    void buyNowWithoutParcelDataHasNoDeadlineYet() {
        Lot lot = lot(SPOT);
        jdbc.update("update catalog.product set shipping_length_cm = null where product_id = (select product_id from auction.auction where auction_id = ?)",
                lot.auctionId());
        long a = buyer(lot);
        BuyNowResponse res = buyNowService.buyNow(a, lot.publicId(), "key-paused-" + a);
        assertNull(res.paymentDueAt());
        assertEquals(Boolean.TRUE, jdbc.queryForObject("select awaiting_seller_data from auction.auction where auction_id = ?",
                Boolean.class, lot.auctionId()));
    }

    @Test
    @DisplayName("AC-01: Mua ngay và đặt giá cùng lúc dùng chung khoá phiên, không có bid nào được ghi sau khi chốt")
    void buyNowRacesWithBid() throws Exception {
        Lot lot = lot(SPOT);
        long buyer = buyer(lot);
        long bidder = buyer(lot);
        CyclicBarrier start = new CyclicBarrier(2);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Object> buy = pool.submit(() -> {
                start.await(10, TimeUnit.SECONDS);
                try {
                    return buyNowService.buyNow(buyer, lot.publicId(), null);
                } catch (ApiException ex) {
                    return ex;
                }
            });
            Future<Object> bid = pool.submit(() -> {
                start.await(10, TimeUnit.SECONDS);
                try {
                    return bidPlacementService.placeBid(bidder,
                            new PlaceBidRequest(lot.publicId(), new BigDecimal("1000"), true, null), null);
                } catch (ApiException ex) {
                    return ex;
                }
            });
            assertInstanceOf(BuyNowResponse.class, get(buy), "bid thấp hơn giá Mua ngay không chặn được Mua ngay");
            Object bidResult = get(bid);

            Map<String, Object> row = auctionRow(lot);
            assertEquals(buyer, ((Number) row.get("winner_id")).longValue());
            OffsetDateTime closedAt = jdbc.queryForObject("select closed_at from auction.auction where auction_id = ?",
                    OffsetDateTime.class, lot.auctionId());
            assertEquals(0, jdbc.queryForObject(
                    "select count(*) from trading.bid where auction_id = ? and bid_time > ?",
                    Long.class, lot.auctionId(), closedAt), "không bid nào được ghi sau khi phiên chốt");
            if (bidResult instanceof ApiException ex) {
                assertStatus(HttpStatus.GONE, ex); // bid đến sau: phiên đã kết thúc
            } else {
                assertEquals("REFUNDED", depositStatus(lot, bidder)); // bid đến trước: vẫn bị Mua ngay vượt và được hoàn cọc
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    @DisplayName("Gửi lại cùng Idempotency-Key trả kết quả cũ; key khác thì 410")
    void idempotentReplay() {
        Lot lot = lot(SPOT);
        long a = buyer(lot);
        BuyNowResponse first = buyNowService.buyNow(a, lot.publicId(), "same-key");
        BuyNowResponse again = buyNowService.buyNow(a, lot.publicId(), "same-key");
        assertEquals(first, again);
        assertStatus(HttpStatus.GONE, assertThrows(ApiException.class,
                () -> buyNowService.buyNow(a, lot.publicId(), "other-key")));
        assertEquals(0, jdbc.queryForObject("""
                select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id = t.wallet_id
                where w.user_id = ?""", Long.class, a), "người thắng không bị hoàn cọc");
        assertEquals("HELD", depositStatus(lot, a));
    }

    // ------------------------------------------------------------------ AC-04

    @Test
    @DisplayName("AC-04: phiên không có giá Mua ngay => 409 BUY_NOW_NOT_AVAILABLE, phiên vẫn mở")
    void noBuyNowPrice() {
        Lot lot = lot(null);
        long a = buyer(lot);
        CodedApiException ex = assertThrows(CodedApiException.class, () -> buyNowService.buyNow(a, lot.publicId(), null));
        assertStatus(HttpStatus.CONFLICT, ex);
        assertEquals(BuyNowService.BUY_NOW_NOT_AVAILABLE, ex.getCode());
        assertEquals(BuyNowService.MSG_NO_BUY_NOW, ex.getMessage());
        assertEquals("ACTIVE", auctionRow(lot).get("status"));
        assertEquals("LOCKED", depositStatus(lot, a));
    }

    @Test
    @DisplayName("AC-04: cọc chưa LOCKED hoặc chưa đặt cọc => 409 Deposit not registered")
    void depositNotLocked() {
        Lot lot = lot(SPOT);
        long pending = buyer(lot);
        jdbc.update("update auction.auction_deposit set status = 'PENDING' where auction_id = ? and user_id = ?",
                lot.auctionId(), pending);
        long noDeposit = user();

        for (long u : List.of(pending, noDeposit)) {
            ApiException ex = assertThrows(ApiException.class, () -> buyNowService.buyNow(u, lot.publicId(), null));
            assertStatus(HttpStatus.CONFLICT, ex);
            assertEquals(BuyNowService.MSG_DEPOSIT, ex.getMessage());
        }
        assertEquals("ACTIVE", auctionRow(lot).get("status"));
    }

    @Test
    @DisplayName("AC-04: Seller tự mua phiên của mình => 403")
    void sellerCannotBuyOwnLot() {
        Lot lot = lot(SPOT);
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 10000, ?)",
                lot.sellerId(), DEPOSIT);
        jdbc.update("""
                insert into auction.auction_deposit (auction_id, user_id, required_amount, status, paid_at)
                values (?, ?, ?, 'LOCKED', now())""", lot.auctionId(), lot.sellerId(), DEPOSIT);

        ApiException ex = assertThrows(ApiException.class,
                () -> buyNowService.buyNow(lot.sellerId(), lot.publicId(), null));
        assertStatus(HttpStatus.FORBIDDEN, ex);
        assertEquals(BuyNowService.MSG_SELLER, ex.getMessage());
        assertEquals("ACTIVE", auctionRow(lot).get("status"));
    }

    @Test
    @DisplayName("AC-04: phiên đã kết thúc => 410; phiên không tồn tại => 404")
    void endedOrMissing() {
        Lot lot = lot(SPOT);
        long a = buyer(lot);
        jdbc.update("update auction.auction set end_time = now() - interval '1 second', "
                + "start_time = now() - interval '2 hours' where auction_id = ?", lot.auctionId());
        assertStatus(HttpStatus.GONE, assertThrows(ApiException.class, () -> buyNowService.buyNow(a, lot.publicId(), null)));
        assertStatus(HttpStatus.NOT_FOUND, assertThrows(ApiException.class,
                () -> buyNowService.buyNow(a, PublicId.format(PublicId.AUCTION, Long.MAX_VALUE), null)));
    }

    // ------------------------------------------------------------------ AC-03

    @Test
    @DisplayName("AC-03: bid từ giá Mua ngay trở lên => 409 BUY_NOW_CONFIRM_REQUIRED kèm giá, không ghi bid; dưới giá thì nhận")
    void bidAtBuyNowPriceNeedsConfirmation() {
        Lot lot = lot(SPOT);
        long a = buyer(lot);

        for (BigDecimal amount : List.of(SPOT, SPOT.add(new BigDecimal("100")))) {
            CodedApiException ex = assertThrows(CodedApiException.class, () -> bidPlacementService.placeBid(a,
                    new PlaceBidRequest(lot.publicId(), amount, true, true), null));
            assertStatus(HttpStatus.CONFLICT, ex);
            assertEquals(BidPlacementServiceImpl.BUY_NOW_CONFIRM_REQUIRED, ex.getCode());
            assertEquals(0, SPOT.compareTo((BigDecimal) ex.getDetails().get("buy_now_price")));
        }
        assertEquals(0, jdbc.queryForObject("select count(*) from trading.bid where auction_id = ?",
                Long.class, lot.auctionId()));

        var placed = bidPlacementService.placeBid(a,
                new PlaceBidRequest(lot.publicId(), new BigDecimal("4900"), true, null), null);
        assertTrue(placed.created());
        assertEquals("ACTIVE", auctionRow(lot).get("status"));
        assertFalse((Boolean) auctionRow(lot).get("closed_by_buy_now"));
    }

    @Test
    @DisplayName("AC-03: phiên không có giá Mua ngay thì bid cao vẫn là bid thường")
    void bidWithoutBuyNowPriceIsNormal() {
        Lot lot = lot(null);
        long a = buyer(lot);
        assertTrue(bidPlacementService.placeBid(a,
                new PlaceBidRequest(lot.publicId(), new BigDecimal("4000"), true, null), null).created());
    }
}
