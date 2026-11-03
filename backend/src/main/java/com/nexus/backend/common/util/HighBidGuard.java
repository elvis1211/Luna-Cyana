package com.nexus.backend.common.util;

import com.nexus.backend.common.exception.ApiException;
import java.math.BigDecimal;
import org.springframework.http.HttpStatus;

/**
 * Chống gõ nhầm: giá đặt (hoặc trần auto-bid) quá 5 lần giá hiện tại phải được xác nhận thêm.
 * Chưa xác nhận -> 428, FE hiện hộp xác nhận rồi gửi lại với confirm_high_amount = true.
 */
public final class HighBidGuard {

    private static final BigDecimal MAX_RATIO = new BigDecimal("5");

    private HighBidGuard() {
    }

    public static void requireConfirmation(BigDecimal amount, BigDecimal currentPrice, Boolean confirmed) {
        if (amount.compareTo(currentPrice.multiply(MAX_RATIO)) > 0 && !Boolean.TRUE.equals(confirmed)) {
            throw new ApiException(HttpStatus.PRECONDITION_REQUIRED,
                    "Amount is more than 5 times the current price and must be confirmed");
        }
    }
}
