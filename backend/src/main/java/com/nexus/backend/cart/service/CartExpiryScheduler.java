package com.nexus.backend.cart.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Clear expired selections and remove cart rows 24 hours after their payment deadline. */
@Slf4j
@Component
public class CartExpiryScheduler {
    private final CartService service;
    public CartExpiryScheduler(CartService service) { this.service = service; }

    @Scheduled(fixedDelayString = "${app.cart.cleanup-interval-ms:60000}", initialDelay = 10000)
    public void cleanup() {
        for (long userId : service.expiredCartOwners()) {
            try { service.cleanupExpired(userId); }
            catch (Exception e) { log.error("Cart expiry cleanup failed for user {}; will retry", userId, e); }
        }
    }
}
