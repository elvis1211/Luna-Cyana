package com.nexus.backend.cart.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Settle overdue winner deposits independently of cart rows, then clear stale cart selections/rows. */
@Slf4j
@Component
public class CartExpiryScheduler {
    private final CartService service;
    private final AuctionForfeitureService forfeitures;
    public CartExpiryScheduler(CartService service, AuctionForfeitureService forfeitures) {
        this.service = service; this.forfeitures = forfeitures;
    }

    @Scheduled(fixedDelayString = "${app.cart.cleanup-interval-ms:60000}", initialDelayString = "${app.cart.cleanup-initial-delay-ms:10000}")
    public void cleanup() {
        for (long auction : forfeitures.overdueAuctionIds()) {
            try { forfeitures.expire(auction); }
            catch (Exception e) { log.error("Deposit forfeiture failed for auction {}; will retry", auction, e); }
        }
        for (long userId : service.expiredCartOwners()) {
            try { service.cleanupExpired(userId); }
            catch (Exception e) { log.error("Cart expiry cleanup failed for user {}; will retry", userId, e); }
        }
    }
}
