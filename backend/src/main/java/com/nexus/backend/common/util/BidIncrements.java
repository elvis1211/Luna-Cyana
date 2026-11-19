package com.nexus.backend.common.util;

import com.nexus.backend.auction.entity.Auction;
import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;

/** Starting-price policy for new auctions, with explicit legacy dispatch for existing ones. */
public final class BidIncrements {

    private static final BigDecimal RATE = new BigDecimal("0.05");
    private static final BigDecimal MINIMUM = new BigDecimal("10000");
    private static final MathContext ONE_SIGNIFICANT_DIGIT = new MathContext(1, RoundingMode.HALF_UP);

    private BidIncrements() {
    }

    /** Null percentage identifies auctions created before the new policy. */
    public static BigDecimal of(Auction auction, BigDecimal currentPrice) {
        return of(auction.getStartPrice(), auction.getBidIncrementPercent(), currentPrice);
    }

    /** Same policy for JDBC projections and managed auctions; null percent preserves legacy behavior. */
    public static BigDecimal of(BigDecimal startingPrice, BigDecimal percent, BigDecimal currentPrice) {
        return percent == null ? of(currentPrice) : fromStartingPrice(startingPrice, percent);
    }

    public static BigDecimal fromStartingPrice(BigDecimal startingPrice, BigDecimal percent) {
        if (percent == null || percent.compareTo(new BigDecimal("5")) < 0) {
            throw new IllegalArgumentException("Bid increment must be at least 5% of starting price");
        }
        BigDecimal raw = startingPrice.multiply(percent).movePointLeft(2);
        BigDecimal unit = raw.compareTo(MINIMUM) < 0 ? new BigDecimal("1000") : MINIMUM;
        return raw.divide(unit, 0, RoundingMode.CEILING).multiply(unit).setScale(2);
    }

    /** Legacy policy, retained for existing auctions. */
    public static BigDecimal of(BigDecimal currentPrice) {
        return currentPrice.multiply(RATE)
                .round(ONE_SIGNIFICANT_DIGIT)
                .max(MINIMUM)
                .setScale(2, RoundingMode.HALF_UP);
    }
}
