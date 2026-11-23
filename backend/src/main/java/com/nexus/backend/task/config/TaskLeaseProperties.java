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

    /** BR-TASK-01 v0.8: số task tối đa một Staff giữ cùng lúc ở các hàng có giới hạn (AUCTION, SUPPORT, FINANCE, OPERATIONS) */
    private int maxHeld = 5;

    /** Hàng không giới hạn số task đang giữ (REVIEW nhận nhiều task, có lease 2 giờ) */
    private java.util.List<String> unlimitedQueues = new java.util.ArrayList<>(java.util.List.of("REVIEW"));

    /** BR-TASK-02: task ở hàng không có lease mà không có thao tác trong khoảng này thì cảnh báo Admin */
    private Duration idleAlertAfter = Duration.ofHours(24);

    public Map<String, Duration> getLease() {
        return lease;
    }

    public int getMaxHeld() {
        return maxHeld;
    }

    public void setMaxHeld(int maxHeld) {
        this.maxHeld = maxHeld;
    }

    public java.util.List<String> getUnlimitedQueues() {
        return unlimitedQueues;
    }

    public void setUnlimitedQueues(java.util.List<String> unlimitedQueues) {
        this.unlimitedQueues = unlimitedQueues;
    }

    public Duration getIdleAlertAfter() {
        return idleAlertAfter;
    }

    public void setIdleAlertAfter(Duration idleAlertAfter) {
        this.idleAlertAfter = idleAlertAfter;
    }

    /** Hàng có giới hạn số task đang giữ hay không (không phân biệt hoa thường) */
    public boolean isLimited(String queue) {
        return queue != null && unlimitedQueues.stream().noneMatch(q -> q.equalsIgnoreCase(queue));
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
