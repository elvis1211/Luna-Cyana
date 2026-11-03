package com.nexus.backend.bid;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.bid.service.BidRateLimiter;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.HighBidGuard;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class BidSafeguardsTest {

    private static final BigDecimal PRICE = new BigDecimal("1000000");

    @Test
    @DisplayName("Đúng 5 lần giá hiện tại không cần xác nhận")
    void highBid_exactlyFiveTimes_noConfirmation() {
        assertDoesNotThrow(() -> HighBidGuard.requireConfirmation(new BigDecimal("5000000"), PRICE, null));
    }

    @Test
    @DisplayName("Quá 5 lần giá hiện tại mà chưa xác nhận -> 428")
    void highBid_aboveFiveTimes_requiresConfirmation() {
        ApiException ex = assertThrows(ApiException.class,
                () -> HighBidGuard.requireConfirmation(new BigDecimal("5000001"), PRICE, false));
        assertEquals(HttpStatus.PRECONDITION_REQUIRED, ex.getStatus());
    }

    @Test
    @DisplayName("Quá 5 lần giá hiện tại và đã xác nhận thì cho qua")
    void highBid_aboveFiveTimes_confirmed() {
        assertDoesNotThrow(() -> HighBidGuard.requireConfirmation(new BigDecimal("5000001"), PRICE, true));
    }

    @Test
    @DisplayName("Bid trong 5 phút cuối gia hạn 5 phút, tối đa 7 lần")
    void antiSniping_stopsAfterSevenExtensions() {
        OffsetDateTime now = OffsetDateTime.now();
        Auction auction = new Auction();
        auction.setEndTime(now.plusMinutes(1));

        for (int i = 1; i <= Auction.MAX_EXTENSIONS; i++) {
            OffsetDateTime before = auction.getEndTime();
            // Luôn đặt giá ngay trước giờ kết thúc mới để bid rơi vào cửa sổ cuối
            assertTrue(auction.extendIfSniping(before.minusSeconds(30)));
            assertEquals(before.plusMinutes(5), auction.getEndTime());
            assertEquals(i, auction.getExtensionCount());
        }

        OffsetDateTime last = auction.getEndTime();
        assertFalse(auction.extendIfSniping(last.minusSeconds(30)));
        assertEquals(last, auction.getEndTime());
        assertEquals(7, auction.getExtensionCount());
    }

    @Test
    @DisplayName("Bid ngoài 5 phút cuối không gia hạn và không tốn lượt")
    void antiSniping_outsideWindow_doesNothing() {
        OffsetDateTime now = OffsetDateTime.now();
        Auction auction = new Auction();
        auction.setEndTime(now.plusMinutes(6));

        assertFalse(auction.extendIfSniping(now));
        assertEquals(0, auction.getExtensionCount());
    }

    @Test
    @DisplayName("Phiên tắt extended_bidding thì không gia hạn")
    void antiSniping_disabledBySeller() {
        OffsetDateTime now = OffsetDateTime.now();
        Auction auction = new Auction();
        auction.setExtendedBidding(false);
        auction.setEndTime(now.plusMinutes(1));

        assertFalse(auction.extendIfSniping(now));
        assertEquals(now.plusMinutes(1), auction.getEndTime());
        assertEquals(0, auction.getExtensionCount());
    }

    @Test
    @DisplayName("Quá 5 lần trong 10 giây -> 429, người khác không bị ảnh hưởng")
    void rateLimiter_blocksSixthAttemptPerUser() {
        BidRateLimiter limiter = new BidRateLimiter();
        for (int i = 0; i < 5; i++) {
            limiter.check(1L);
        }

        ApiException ex = assertThrows(ApiException.class, () -> limiter.check(1L));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatus());
        assertDoesNotThrow(() -> limiter.check(2L));
    }
}
