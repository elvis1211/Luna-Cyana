package com.nexus.backend.auction.service;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.util.PublicId;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Called only while holding the auction row lock, in the bid transaction. */
@Service
public class AuctionAntiSniping {
    private final Duration window;
    private final Duration extension;
    private final AuditService audit;

    public AuctionAntiSniping(@Value("${app.auction.anti-sniping.window}") Duration window,
                             @Value("${app.auction.anti-sniping.extension}") Duration extension,
                             AuditService audit) {
        if (window.isNegative() || window.isZero() || extension.isNegative() || extension.isZero()) {
            throw new IllegalArgumentException("Anti-sniping durations must be positive");
        }
        this.window = window;
        this.extension = extension;
        this.audit = audit;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public boolean extend(Auction auction, Long bidderId, OffsetDateTime bidTime) {
        OffsetDateTime before = auction.getEndTime();
        if (!auction.extendIfSniping(bidTime, window, extension)) {
            return false;
        }
        audit.record(bidderId, "AUCTION_EXTENDED", "AUCTION",
                PublicId.format(PublicId.AUCTION, auction.getAuctionId()), "ANTI_SNIPING", null,
                Map.of("end_time", before),
                Map.of("end_time", auction.getEndTime(), "extension_count", auction.getExtensionCount(),
                        "bid_time", bidTime));
        return true;
    }
}
