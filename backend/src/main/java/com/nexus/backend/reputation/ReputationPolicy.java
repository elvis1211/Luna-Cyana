package com.nexus.backend.reputation;

import java.math.BigDecimal;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Tham số điểm uy tín theo đặc tả v0.8 mục 8 (BR-REP-01..03). Admin điều chỉnh qua cấu hình (OPEN-B), không ghi cứng.
 * Mức: 80-100 Bình thường, 50-79 Cảnh báo, 20-49 Hạn chế tự động, dưới 20 Khoá tự động.
 */
@Component
public class ReputationPolicy {

    public enum Level { NORMAL, WARNING, RESTRICTED, LOCKED }

    private final BigDecimal max;
    private final BigDecimal min;
    private final BigDecimal warningBelow;
    private final BigDecimal restrictedBelow;
    private final BigDecimal lockedBelow;
    private final int completionBonus;
    private final int dailyBonusCap;
    private final Duration completionAfter;
    private final Duration appealWindow;

    public ReputationPolicy(@Value("${app.reputation.max-score:100}") BigDecimal max,
                            @Value("${app.reputation.min-score:0}") BigDecimal min,
                            @Value("${app.reputation.warning-below:80}") BigDecimal warningBelow,
                            @Value("${app.reputation.restricted-below:50}") BigDecimal restrictedBelow,
                            @Value("${app.reputation.locked-below:20}") BigDecimal lockedBelow,
                            @Value("${app.reputation.completion-bonus:2}") int completionBonus,
                            @Value("${app.reputation.daily-bonus-cap:10}") int dailyBonusCap,
                            @Value("${app.reputation.completion-after:7d}") Duration completionAfter,
                            @Value("${app.reputation.appeal-window:7d}") Duration appealWindow) {
        if (min.compareTo(lockedBelow) > 0 || lockedBelow.compareTo(restrictedBelow) > 0
                || restrictedBelow.compareTo(warningBelow) > 0 || warningBelow.compareTo(max) > 0
                || completionBonus < 0 || dailyBonusCap < 0) {
            throw new IllegalArgumentException("Invalid reputation thresholds");
        }
        this.max = max;
        this.min = min;
        this.warningBelow = warningBelow;
        this.restrictedBelow = restrictedBelow;
        this.lockedBelow = lockedBelow;
        this.completionBonus = completionBonus;
        this.dailyBonusCap = dailyBonusCap;
        this.completionAfter = completionAfter;
        this.appealWindow = appealWindow;
    }

    /** Mặc định v0.8, dùng cho test không chạy Spring */
    public static ReputationPolicy defaults() {
        return new ReputationPolicy(new BigDecimal("100"), BigDecimal.ZERO, new BigDecimal("80"), new BigDecimal("50"),
                new BigDecimal("20"), 2, 10, Duration.ofDays(7), Duration.ofDays(7));
    }

    public Level level(BigDecimal score) {
        if (score.compareTo(lockedBelow) < 0) {
            return Level.LOCKED;
        }
        if (score.compareTo(restrictedBelow) < 0) {
            return Level.RESTRICTED;
        }
        if (score.compareTo(warningBelow) < 0) {
            return Level.WARNING;
        }
        return Level.NORMAL;
    }

    /** Delta thực sự áp dụng để điểm sau thay đổi nằm trong [min, max] (trần 100, sàn 0) */
    public int clampDelta(BigDecimal before, int delta) {
        // Điểm cũ ngoài khoảng (dữ liệu trước v0.8) chỉ được kéo về phía khoảng hợp lệ, không bị đẩy xa thêm
        if (delta > 0 && before.compareTo(max) >= 0 || delta < 0 && before.compareTo(min) <= 0) {
            return 0;
        }
        BigDecimal target = before.add(BigDecimal.valueOf(delta));
        // Chỉ kẹp theo chiều đang thay đổi: cộng thì không vượt trần, trừ thì không xuống dưới sàn
        BigDecimal after = delta > 0 ? target.min(max) : target.max(min);
        return after.subtract(before).intValue();
    }

    public BigDecimal max() { return max; }
    public BigDecimal lockedBelow() { return lockedBelow; }
    public BigDecimal restrictedBelow() { return restrictedBelow; }
    public int completionBonus() { return completionBonus; }
    public int dailyBonusCap() { return dailyBonusCap; }
    public Duration completionAfter() { return completionAfter; }
    public Duration appealWindow() { return appealWindow; }
}
