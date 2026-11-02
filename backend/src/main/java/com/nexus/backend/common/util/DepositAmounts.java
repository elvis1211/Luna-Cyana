package com.nexus.backend.common.util;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Tiền cọc tham gia đấu giá (BR-DEP-01): 10% giá khởi điểm, làm tròn lên tới 10.000, tối thiểu 10.000, không vượt quá giá khởi điểm. */
public final class DepositAmounts {

    private static final BigDecimal RATE = new BigDecimal("0.10");
    private static final BigDecimal MINIMUM = new BigDecimal("10000");
    /** setScale(-4) = bội số của 10.000 */
    private static final int ROUND_TO_TEN_THOUSAND = -4;

    private DepositAmounts() {
    }

    public static BigDecimal of(BigDecimal startPrice) {
        BigDecimal byRate = startPrice.multiply(RATE).setScale(ROUND_TO_TEN_THOUSAND, RoundingMode.CEILING);
        return byRate.max(MINIMUM).min(startPrice).setScale(2, RoundingMode.HALF_UP);
    }
}
