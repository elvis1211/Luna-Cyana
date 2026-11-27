package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.auction.service.AuctionCloseService;
import com.nexus.backend.auction.service.WinnerPaymentClock;
import com.nexus.backend.cart.repository.AuctionForfeitureRepository;
import com.nexus.backend.cart.repository.CartRepository;
import jakarta.persistence.EntityManager;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** Đồng hồ thanh toán của người thắng chỉ chạy khi người bán đã đủ dữ liệu (số đo đóng gói) — chốt 27/11/2026. */
@SpringBootTest
@Transactional
class WinnerPaymentClockIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired EntityManager em;
    @Autowired AuctionCloseService closer;
    @Autowired WinnerPaymentClock clock;
    @Autowired CartRepository carts;
    @Autowired AuctionForfeitureRepository forfeits;

    long buyer;
    long product;
    long auction;

    @BeforeEach
    void seed() {
        String name = "zq-clock-" + UUID.randomUUID().toString().substring(0, 12);
        buyer = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?,'x',?) returning user_id",
                Long.class, name, name + "@example.test");
        product = jdbc.queryForObject("""
                insert into catalog.product(category_id,product_name,price,review_status,status)
                values ((select min(category_id) from catalog.category),'Clock lot',1000000,'APPROVED','ACTIVE') returning product_id""", Long.class);
        // Phiên đã hết giờ (đóng từ 2 ngày trước) để thấy rõ: nếu tính từ end_time thì đã quá hạn
        auction = jdbc.queryForObject("""
                insert into auction.auction(product_id,start_time,end_time,start_price,bid_increment,reserve_price,status)
                values (?,now()-interval '3 days',now()-interval '2 days',1000000,50000,1000000,'ACTIVE') returning auction_id""", Long.class, product);
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount,status) values (?,?,1100000,'VALID')", buyer, auction);
    }

    private void measure() {
        jdbc.update("""
                update catalog.product set shipping_weight_grams=800, shipping_length_cm=30, shipping_width_cm=20, shipping_height_cm=12
                where product_id=?""", product);
    }

    @Test
    @DisplayName("Thiếu số đo: chốt phiên không có hạn thanh toán; bổ sung xong mới bắt đầu tính giờ")
    void missingParcelPausesThePaymentClockUntilDataIsComplete() {
        assertTrue(closer.close(auction));
        em.flush();
        assertTrue(jdbc.queryForObject("select awaiting_seller_data from auction.auction where auction_id=?", Boolean.class, auction));
        // Giỏ và tịch thu cọc đều thấy "chưa có hạn"
        assertNull(carts.latestLot(product).orElseThrow().payFrom());
        assertNull(forfeits.winner(auction).orElseThrow().payFrom());
        assertFalse(forfeits.overdueAuctions(OffsetDateTime.now().plusDays(30)).contains(auction), "đang chờ người bán thì không bị tịch thu cọc");

        // Chưa đủ số đo: quét không bắt đầu tính giờ
        assertEquals(0, clock.resumeForProduct(product));
        measure();
        assertEquals(1, clock.resumeForProduct(product));
        assertFalse(jdbc.queryForObject("select awaiting_seller_data from auction.auction where auction_id=?", Boolean.class, auction));
        OffsetDateTime from = carts.latestLot(product).orElseThrow().payFrom();
        assertNotNull(from);
        assertTrue(from.isAfter(OffsetDateTime.now().minusMinutes(5)), "tính giờ từ lúc dữ liệu đủ, không phải từ lúc chốt phiên");
        assertFalse(forfeits.overdueAuctions(OffsetDateTime.now().minusHours(24)).contains(auction), "còn trong hạn 24 giờ mới");
    }

    @Test
    @DisplayName("Đủ số đo lúc chốt: tính giờ như cũ từ giờ kết thúc phiên")
    void completeParcelKeepsTheOriginalDeadline() {
        measure();
        assertTrue(closer.close(auction));
        em.flush();
        assertFalse(jdbc.queryForObject("select awaiting_seller_data from auction.auction where auction_id=?", Boolean.class, auction));
        var lot = carts.latestLot(product).orElseThrow();
        assertEquals(lot.endTime().toInstant(), lot.payFrom().toInstant());
    }
}
