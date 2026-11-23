package com.nexus.backend.staffops.common;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Biểu phí ký gửi theo tier giá trị thẩm định (BR-FEE-01, BR-FEE-03; kịch bản AT-20, AT-21 của v0.8). */
class OpsSettingsTest {

    private final OpsSettings settings = new OpsSettings();

    @BeforeEach
    void defaults() {
        // Giá trị mặc định của @Value trong OpsSettings
        settings.tier2From = new BigDecimal("5000000");
        settings.tier3From = new BigDecimal("20000000");
        settings.feeOnlineTier1 = new BigDecimal("99000");
        settings.feeOnlineTier2 = new BigDecimal("199000");
        settings.feeOnlineTier3 = new BigDecimal("299000");
        settings.feePremiumTier1 = new BigDecimal("299000");
        settings.feePremiumTier2 = new BigDecimal("499000");
        settings.feePremiumTier3 = new BigDecimal("999000");
    }

    @ParameterizedTest
    @CsvSource({
            "4000000, TIER_1, 99000, 299000",
            "4999999, TIER_1, 99000, 299000",
            "5000000, TIER_2, 199000, 499000",
            "10000000, TIER_2, 199000, 499000",
            "19999999, TIER_2, 199000, 499000",
            "20000000, TIER_3, 299000, 999000",
            "25000000, TIER_3, 299000, 999000"
    })
    void feeByTier(String marketValue, String tier, String online, String premium) {
        String actual = settings.tierOf(new BigDecimal(marketValue));
        assertEquals(tier, actual);
        assertEquals(new BigDecimal(online), settings.serviceFee("ONLINE", actual));
        assertEquals(new BigDecimal(premium), settings.serviceFee("PREMIUM", actual));
    }
}
