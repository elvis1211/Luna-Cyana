package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class WinnerPaymentClockFormatTest {

    @Test
    void formatsMoneyTheWayTheTemplateSamplesDo() {
        assertEquals("1.000.000 đ", com.nexus.backend.auction.service.WinnerPaymentClock.vnd(new BigDecimal("1000000.00")));
        assertEquals("900 đ", com.nexus.backend.auction.service.WinnerPaymentClock.vnd(new BigDecimal("900")));
        assertEquals("", com.nexus.backend.auction.service.WinnerPaymentClock.vnd(null));
    }
}
