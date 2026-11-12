package com.nexus.backend.task.config;

import java.time.Duration;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Thời gian lease theo từng hàng: app.task.lease.&lt;QUEUE&gt; (vd app.task.lease.REVIEW=2h).
 * Hàng không khai báo thì không có lease: task giữ đến khi hoàn tất, trả lại hoặc Admin thu hồi.
 */
@ConfigurationProperties(prefix = "app.task")
public class TaskLeaseProperties {

    private final Map<String, Duration> lease = new HashMap<>();

    public Map<String, Duration> getLease() {
        return lease;
    }

    /** Lease của hàng; rỗng nếu hàng không cấu hình (hoặc cấu hình &lt;= 0). Không phân biệt hoa thường. */
    public Optional<Duration> leaseFor(String queue) {
        if (queue == null) {
            return Optional.empty();
        }
        for (Map.Entry<String, Duration> e : lease.entrySet()) {
            if (e.getKey().toUpperCase(Locale.ROOT).equals(queue.toUpperCase(Locale.ROOT))) {
                Duration d = e.getValue();
                return d == null || d.isZero() || d.isNegative() ? Optional.empty() : Optional.of(d);
            }
        }
        return Optional.empty();
    }
}
