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
}
