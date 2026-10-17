package com.nexus.backend.auth.service;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Giới hạn số lần gọi theo IP để trả 429 (chống tạo tài khoản hàng loạt / spam gửi mail OTP).
 * Dùng chung cho register / resend-otp / forgot-password, mỗi API một tiền tố key riêng (vd: "register:" + ip).
 *
 * Cửa sổ cố định: tối đa MAX_ATTEMPTS lần mỗi WINDOW cho mỗi IP.
 * Lưu trong bộ nhớ như LoginAttemptService: đủ cho 1 instance, mất khi restart, không chia sẻ giữa
 * nhiều instance (khi scale ngang nên chuyển sang Redis).
 */
@Component
public class RegisterRateLimiter {

    static final int MAX_ATTEMPTS = 10;
    static final Duration WINDOW = Duration.ofHours(1);
    private static final int CLEANUP_THRESHOLD = 10_000;

    private record Window(int count, Instant startedAt) {
    }

    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();

    /** Ghi nhận 1 lần gọi. Trả về true nếu vẫn trong hạn mức, false nếu vượt (=> 429). */
    public boolean tryAcquire(String key) {
        Instant now = Instant.now();
        if (windows.size() > CLEANUP_THRESHOLD) {
            windows.values().removeIf(w -> isExpired(w, now));
        }
        Window updated = windows.compute(key, (k, current) ->
                (current == null || isExpired(current, now))
                        ? new Window(1, now)
                        : new Window(current.count() + 1, current.startedAt()));
        return updated.count() <= MAX_ATTEMPTS;
    }

    private boolean isExpired(Window w, Instant now) {
        return w.startedAt().plus(WINDOW).isBefore(now);
    }
}
