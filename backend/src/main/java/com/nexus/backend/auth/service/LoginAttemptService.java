package com.nexus.backend.auth.service;

import com.nexus.backend.common.config.AuthProperties;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Đếm số lần đăng nhập sai để trả 429 khi vượt ngưỡng (chống dò mật khẩu).
 *
 * Lưu trong bộ nhớ: đủ cho 1 instance backend; mất khi restart và KHÔNG chia sẻ giữa nhiều instance
 * (khi scale ngang nên chuyển sang Redis). Khoá đếm là "email|IP" để kẻ xấu không thể khoá tài khoản
 * của người khác chỉ bằng cách gửi sai mật khẩu từ máy của hắn.
 */
@Component
public class LoginAttemptService {

    private static final int CLEANUP_THRESHOLD = 10_000;

    private record Entry(int failures, Instant lastFailureAt, Instant lockedUntil) {
    }

    private final ConcurrentHashMap<String, Entry> entries = new ConcurrentHashMap<>();
    private final int maxFailures;
    private final Duration lockDuration;

    public LoginAttemptService(AuthProperties props) {
        this.maxFailures = props.login().maxFailedAttempts();
        this.lockDuration = props.login().lockDuration();
    }

    /** Đang bị khoá? */
    public boolean isLocked(String key) {
        Entry entry = entries.get(key);
        return entry != null && entry.lockedUntil() != null && Instant.now().isBefore(entry.lockedUntil());
    }

    /** Ghi nhận 1 lần sai. Trả về true nếu lần sai này làm khoá bị kích hoạt. */
    public boolean recordFailure(String key) {
        Instant now = Instant.now();
        if (entries.size() > CLEANUP_THRESHOLD) {
            entries.values().removeIf(e -> isStale(e, now));
        }
        Entry updated = entries.compute(key, (k, current) -> {
            int failures = (current == null || isStale(current, now)) ? 1 : current.failures() + 1;
            Instant lockedUntil = failures >= maxFailures ? now.plus(lockDuration) : null;
            return new Entry(failures, now, lockedUntil);
        });
        return updated.lockedUntil() != null;
    }

    /** Đăng nhập thành công => xoá bộ đếm. */
    public void reset(String key) {
        entries.remove(key);
    }

    /** Bản ghi cũ không còn tác dụng: đã hết khoá, hoặc lần sai gần nhất đã quá cửa sổ đếm. */
    private boolean isStale(Entry e, Instant now) {
        if (e.lockedUntil() != null) {
            return !now.isBefore(e.lockedUntil());
        }
        return e.lastFailureAt().plus(lockDuration).isBefore(now);
    }
}
