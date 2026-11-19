package com.nexus.backend.bid;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.service.AuctionAntiSniping;
import com.nexus.backend.audit.service.AuditService;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AuctionAntiSnipingTest {
    private final AuditService audit = mock(AuditService.class);
    private final AuctionAntiSniping service = new AuctionAntiSniping(Duration.ofMinutes(10), Duration.ofMinutes(3), audit);

    @Test
    void repeatedBidsAuditEachExtensionWithBeforeAndAfter() {
        Auction auction = new Auction();
        auction.setAuctionId(7L);
        auction.setExtendedBidding(false);
        auction.setEndTime(OffsetDateTime.parse("2026-11-17T10:00:00Z"));
        for (int i = 1; i <= 20; i++) {
            var before = auction.getEndTime();
            var bidTime = before.minusMinutes(1);
            assertTrue(service.extend(auction, 2L, bidTime));
            assertEquals(before.plusMinutes(3), auction.getEndTime());
            verify(audit).record(2L, "AUCTION_EXTENDED", "AUCTION", "AUC-007", "ANTI_SNIPING", null,
                    Map.of("end_time", before), Map.of("end_time", before.plusMinutes(3),
                            "extension_count", i, "bid_time", bidTime));
        }
    }

    @Test
    void windowBoundaryAndExpiredBids() {
        Auction auction = new Auction();
        auction.setAuctionId(7L);
        var end = OffsetDateTime.parse("2026-11-17T10:00:00Z");
        auction.setEndTime(end);
        assertFalse(service.extend(auction, 2L, end.minusMinutes(10).minusNanos(1)));
        assertFalse(service.extend(auction, 2L, end));
        assertFalse(service.extend(auction, 2L, end.plusSeconds(1)));
        verifyNoInteractions(audit);
        assertTrue(service.extend(auction, 2L, end.minusMinutes(10)));
        assertEquals(end.plusMinutes(3), auction.getEndTime());
    }

    @Test
    void durationsComeFromConfiguration() {
        var configured = new AuctionAntiSniping(Duration.ofMinutes(2), Duration.ofSeconds(30), audit);
        Auction auction = new Auction();
        auction.setAuctionId(7L);
        var end = OffsetDateTime.parse("2026-11-17T10:00:00Z");
        auction.setEndTime(end);
        assertFalse(configured.extend(auction, 2L, end.minusMinutes(3)));
        assertTrue(configured.extend(auction, 2L, end.minusMinutes(1)));
        assertEquals(end.plusSeconds(30), auction.getEndTime());
    }
}
