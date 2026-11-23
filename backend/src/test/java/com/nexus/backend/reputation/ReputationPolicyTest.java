package com.nexus.backend.reputation;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.nexus.backend.reputation.ReputationPolicy.Level;
import java.math.BigDecimal;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Mức điểm và trần/sàn theo đặc tả v0.8 mục 8 (BR-REP-01, BR-REP-02; AT-43, AT-44, AT-46). */
class ReputationPolicyTest {

    private final ReputationPolicy policy = ReputationPolicy.defaults();

    @ParameterizedTest
    @CsvSource({
            "100, NORMAL", "80, NORMAL", "79, WARNING", "50, WARNING", "49, RESTRICTED",
            "45, RESTRICTED", "20, RESTRICTED", "19, LOCKED", "15, LOCKED", "0, LOCKED"
    })
    void levels(String score, Level level) {
        assertEquals(level, policy.level(new BigDecimal(score)));
    }

    @ParameterizedTest
    @CsvSource({
            // điểm trước, delta yêu cầu, delta thực áp dụng
            "100, 2, 0",     // AT-46: đang 100 thì không cộng
            "99, 2, 1",      // chỉ cộng tới trần
            "80, 2, 2",
            "15, -20, -15",  // không xuống dưới 0
            "0, -10, 0",
            "50, -30, -30",
            "105, 2, 0",     // dữ liệu cũ vượt trần: không đẩy xa thêm
            "105, -10, -10", // nhưng được kéo về
            "-5, 3, 3"
    })
    void clampKeepsScoreWithinZeroAndHundred(String before, int delta, int applied) {
        assertEquals(applied, policy.clampDelta(new BigDecimal(before), delta));
    }
}
