package com.nexus.backend.common.util;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;

/**
 * Bước giá của auction: 5% giá hiện tại, làm tròn còn 1 chữ số có nghĩa, tối thiểu 10.000đ.
 * Ví dụ: 1.234.000 -> 61.700 -> 60.000; 1.500.000 -> 75.000 -> 80.000.
 */
public final class BidIncrements {

    private static final BigDecimal RATE = new BigDecimal("0.05");
    private static final BigDecimal MINIMUM = new BigDecimal("10000");
    private static final MathContext ONE_SIGNIFICANT_DIGIT = new MathContext(1, RoundingMode.HALF_UP);

    private BidIncrements() {
    }

    public static BigDecimal of(BigDecimal currentPrice) {
        return currentPrice.multiply(RATE)
                .round(ONE_SIGNIFICANT_DIGIT)
                .max(MINIMUM)
                .setScale(2, RoundingMode.HALF_UP);
    }
}
