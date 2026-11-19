package com.nexus.backend.common.util;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class BidIncrementsTest {

    @ParameterizedTest
    @CsvSource({
            "50000, 10000",       // dưới mức sàn
            "200000, 10000",      // đúng mức sàn
            "420000, 20000",
            "1234000, 60000",
            "1500000, 80000",     // 75.000: làm tròn lên
            "3870000, 200000",
            "7250000, 400000",
            "26800000, 1000000",
            "30000000, 2000000"   // 1.500.000: làm tròn lên
    })
    void roundsFivePercentToOneSignificantDigit(String price, String expected) {
        assertEquals(0, new BigDecimal(expected).compareTo(BidIncrements.of(new BigDecimal(price))));
    }

    @ParameterizedTest
    @CsvSource({"1020000000,5,51000000", "1020000000,10,102000000", "1020000000,15,153000000",
            "1020000000,7.5,76500000", "10000,5,1000", "199999,5,10000", "200000,5,10000", "200001,5,20000"})
    void newPolicyRoundsUpByCurrencyUnit(String start, String percent, String expected) {
        assertEquals(0, new BigDecimal(expected).compareTo(
                BidIncrements.fromStartingPrice(new BigDecimal(start), new BigDecimal(percent))));
    }

    @org.junit.jupiter.api.Test
    void usesStartingPriceAndPreservesLegacyAuctions() {
        var auction = new com.nexus.backend.auction.entity.Auction();
        auction.setStartPrice(new BigDecimal("1020000000"));
        assertEquals(0, new BigDecimal("50000000").compareTo(BidIncrements.of(auction, auction.getStartPrice())));
        auction.setBidIncrementPercent(new BigDecimal("5"));
        assertEquals(0, new BigDecimal("51000000").compareTo(BidIncrements.of(auction, new BigDecimal("2000000000"))));
        org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class,
                () -> BidIncrements.fromStartingPrice(auction.getStartPrice(), new BigDecimal("3")));
    }
}
