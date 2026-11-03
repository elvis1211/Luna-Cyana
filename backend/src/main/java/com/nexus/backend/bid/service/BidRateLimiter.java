package com.nexus.backend.bid.service;

import com.nexus.backend.common.exception.ApiException;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Giới hạn số lần đặt giá / lưu auto-bid của mỗi user để trả 429, kiểm tra trước khi vào transaction giữ khoá auction.
 *
 * Cửa sổ cố định: tối đa MAX_ATTEMPTS lần mỗi WINDOW, tính chung mọi auction.
 * Lưu trong bộ nhớ như RegisterRateLimiter: đủ cho 1 instance, khi scale ngang nên chuyển sang Redis.
 */
@Component
public class BidRateLimiter {

    static final int MAX_ATTEMPTS = 5;
    static final Duration WINDOW = Duration.ofSeconds(10);
    private static final int CLEANUP_THRESHOLD = 10_000;

    private record Window(int count, Instant startedAt) {
    }

    private final ConcurrentHashMap<Long, Window> windows = new ConcurrentHashMap<>();

    public void check(Long userId) {
        Instant now = Instant.now();
        if (windows.size() > CLEANUP_THRESHOLD) {
            windows.values().removeIf(w -> isExpired(w, now));
        }
        Window updated = windows.compute(userId, (k, current) ->
                (current == null || isExpired(current, now))
                        ? new Window(1, now)
                        : new Window(current.count() + 1, current.startedAt()));
        if (updated.count() > MAX_ATTEMPTS) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many bids. Please wait a moment and try again.");
        }
    }

    private boolean isExpired(Window w, Instant now) {
        return w.startedAt().plus(WINDOW).isBefore(now);
    }
}
