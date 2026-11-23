package com.nexus.backend.staffops.session;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.nexus.backend.common.util.BidIncrements;
import java.math.BigDecimal;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Bước giá Seller đã đồng ý phải trùng bước giá phòng đấu giá tính lại từ % lưu trong auction (v0.8 mục 6.2). */
class SessionIncrementPercentTest {

    @ParameterizedTest
    @CsvSource({
            "3000000, 150000", "3000000, 170000", "3000000, 160000", "1500000, 80000", "135000, 7000",
            "190000, 10000", "300000, 20000", "7000000, 370000", "14500000000, 730000000", "999999, 50000", "987654321000, 49382720000"})
    void recomputedIncrementMatchesAcceptedProposal(long start, long increment) {
        BigDecimal s = BigDecimal.valueOf(start);
        BigDecimal percent = StaffSessionService.incrementPercent(s, BigDecimal.valueOf(increment));
        assertEquals(0, BidIncrements.fromStartingPrice(s, percent).compareTo(BigDecimal.valueOf(increment)),
                () -> "start " + start + " increment " + increment + " -> percent " + percent);
    }
}
