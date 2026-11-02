package com.nexus.backend.common.util;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Tiền cọc tham gia đấu giá (BR-DEP-01): 10% giá khởi điểm, làm tròn tới triệu, tối thiểu 5.000.000. */
public final class DepositAmounts {

    private static final BigDecimal RATE = new BigDecimal("0.10");
    private static final BigDecimal MINIMUM = new BigDecimal("5000000");

    private DepositAmounts() {
    }

    public static BigDecimal of(BigDecimal startPrice) {
        BigDecimal byRate = startPrice.multiply(RATE).setScale(-6, RoundingMode.HALF_UP);
        return byRate.max(MINIMUM).setScale(2, RoundingMode.HALF_UP);
    }
}
