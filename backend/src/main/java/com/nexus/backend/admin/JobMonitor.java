package com.nexus.backend.admin;

import io.micrometer.observation.Observation;
import io.micrometer.observation.ObservationHandler;
import io.micrometer.observation.ObservationRegistry;
import java.lang.reflect.Method;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationContext;
import org.springframework.context.event.ContextRefreshedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.env.Environment;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.annotation.SchedulingConfigurer;
import org.springframework.scheduling.config.ScheduledTaskRegistrar;
import org.springframework.scheduling.support.ScheduledTaskObservationContext;
import org.springframework.stereotype.Component;
import org.springframework.util.ClassUtils;
import org.springframework.util.ReflectionUtils;

/**
 * Theo dõi tác vụ nền (@Scheduled) cho trang Admin "Tác vụ nền": danh sách job đang bật, lần chạy gần nhất, thời lượng, lỗi.
 * Ghi nhận qua Observation của Spring Scheduling (không đụng code từng job). Lịch sử giữ trong bộ nhớ (N lần gần nhất mỗi job),
 * mất khi khởi động lại; đủ cho giám sát vận hành, không phải nhật ký kiểm toán.
 */
@Component
public class JobMonitor implements SchedulingConfigurer, ObservationHandler<ScheduledTaskObservationContext> {

    private static final String START = JobMonitor.class.getName() + ".start";

    public record Run(OffsetDateTime startedAt, long durationMs, String status, String message) {
    }

    private static final class Job {
        final String name;
        final String handler;
        final String description;
        final Long intervalMs;
        final String cron;
        final Deque<Run> runs = new ArrayDeque<>();
        long failures;

        Job(String name, String handler, String description, Long intervalMs, String cron) {
            this.name = name;
            this.handler = handler;
            this.description = description;
            this.intervalMs = intervalMs;
            this.cron = cron;
        }
    }

    private final Map<String, Job> jobs = new ConcurrentHashMap<>();
    private final ApplicationContext context;
    private final Environment env;
    private final Duration lagThreshold;
    private final int keepRuns;

    public JobMonitor(ApplicationContext context, Environment env,
                      @Value("${app.admin.jobs.lag-threshold:30s}") Duration lagThreshold,
                      @Value("${app.admin.jobs.keep-runs:50}") int keepRuns) {
        this.context = context;
        this.env = env;
        this.lagThreshold = lagThreshold;
        this.keepRuns = Math.max(1, keepRuns);
    }

    @Override
    public void configureTasks(ScheduledTaskRegistrar registrar) {
        ObservationRegistry registry = ObservationRegistry.create();
        registry.observationConfig().observationHandler(this);
        registrar.setObservationRegistry(registry);
    }

    /** Liệt kê mọi phương thức @Scheduled của các bean đang bật (job tắt bằng cấu hình không có bean nên không hiện) */
    @EventListener(ContextRefreshedEvent.class)
    public void discover() {
        for (String bean : context.getBeanDefinitionNames()) {
            Class<?> type;
            try {
                type = context.getType(bean, false);
            } catch (RuntimeException e) {
                continue;
            }
            if (type == null) {
                continue;
            }
            Class<?> user = ClassUtils.getUserClass(type);
            if (!user.getName().startsWith("com.nexus.")) {
                continue;
            }
            for (Method m : ReflectionUtils.getUniqueDeclaredMethods(user)) {
                Scheduled s = AnnotatedElementUtils.findMergedAnnotation(m, Scheduled.class);
                if (s == null) {
                    continue;
                }
                String name = name(user, m);
                jobs.computeIfAbsent(name, k -> new Job(k, user.getName() + "." + m.getName(), describe(s), interval(s),
                        s.cron().isEmpty() ? null : env.resolvePlaceholders(s.cron())));
            }
        }
    }

    private static String name(Class<?> type, Method m) {
        return ClassUtils.getUserClass(type).getSimpleName() + "." + m.getName();
    }

    private String describe(Scheduled s) {
        if (!s.cron().isEmpty()) {
            return "cron " + env.resolvePlaceholders(s.cron());
        }
        return s.fixedRate() > 0 || !s.fixedRateString().isEmpty() ? "fixed rate" : "fixed delay";
    }

    private Long interval(Scheduled s) {
        if (s.fixedDelay() > 0) {
            return s.fixedDelay();
        }
        if (s.fixedRate() > 0) {
            return s.fixedRate();
        }
        String raw = !s.fixedDelayString().isEmpty() ? s.fixedDelayString() : s.fixedRateString();
        return raw.isEmpty() ? null : parseMillis(env.resolvePlaceholders(raw));
    }

    static Long parseMillis(String value) {
        String v = value.trim().toLowerCase(Locale.ROOT);
        try {
            if (v.matches("\\d+")) {
                return Long.parseLong(v);
            }
            if (v.startsWith("pt") || v.startsWith("p")) {
                return Duration.parse(value.trim().toUpperCase(Locale.ROOT)).toMillis();
            }
            var m = java.util.regex.Pattern.compile("(\\d+)(ms|s|m|h|d)").matcher(v);
            if (m.matches()) {
                long n = Long.parseLong(m.group(1));
                return switch (m.group(2)) {
                    case "ms" -> n;
                    case "s" -> n * 1000;
                    case "m" -> n * 60_000;
                    case "h" -> n * 3_600_000;
                    default -> n * 86_400_000;
                };
            }
        } catch (RuntimeException ignored) {
            // không đọc được: để trống
        }
        return null;
    }

    // ------------------------------------------------------------------ Observation

    @Override
    public boolean supportsContext(Observation.Context context) {
        return context instanceof ScheduledTaskObservationContext;
    }

    @Override
    public void onStart(ScheduledTaskObservationContext context) {
        context.put(START, System.nanoTime());
    }

    @Override
    public void onStop(ScheduledTaskObservationContext context) {
        Long start = context.get(START);
        long ms = start == null ? 0 : (System.nanoTime() - start) / 1_000_000;
        Throwable error = context.getError();
        String name = name(context.getTargetClass(), context.getMethod());
        record(name, context.getTargetClass().getName() + "." + context.getMethod().getName(), ms, error);
    }

    /** Ghi một lần chạy (cũng dùng trong test) */
    public void record(String name, String handler, long durationMs, Throwable error) {
        Job job = jobs.computeIfAbsent(name, k -> new Job(k, handler, "", null, null));
        String status = error != null ? "FAILED" : durationMs > lagThreshold.toMillis() ? "LAGGING" : "OK";
        String message = error != null ? error.getClass().getSimpleName() + ": " + String.valueOf(error.getMessage())
                : "Hoàn tất trong " + durationMs + " ms";
        synchronized (job) {
            job.runs.addFirst(new Run(OffsetDateTime.now(ZoneOffset.UTC).minusNanos(durationMs * 1_000_000), durationMs, status, message));
            while (job.runs.size() > keepRuns) {
                job.runs.removeLast();
            }
            if (error != null) {
                job.failures++;
            }
        }
    }

    // ------------------------------------------------------------------ đọc

    public Map<String, Object> list() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Job job : jobs.values().stream().sorted(Comparator.comparing(j -> j.name)).toList()) {
            Run last;
            long failures;
            synchronized (job) {
                last = job.runs.peekFirst();
                failures = job.failures;
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", job.name);
            m.put("handler", job.handler);
            m.put("description", job.description);
            m.put("interval_ms", job.intervalMs);
            m.put("cron", job.cron);
            m.put("last_run_at", last == null ? null : last.startedAt());
            m.put("duration_ms", last == null ? null : last.durationMs());
            m.put("sla_ms", lagThreshold.toMillis());
            m.put("status", last == null ? "NOT_RUN" : last.status());
            m.put("result_note", last == null ? "Chưa chạy từ lần khởi động này" : last.message());
            m.put("failures_since_start", failures);
            out.add(m);
        }
        return Map.of("jobs", out, "checked_at", OffsetDateTime.now(ZoneOffset.UTC));
    }

    public Map<String, Object> runs(String name) {
        Job job = jobs.get(name);
        if (job == null) {
            throw new com.nexus.backend.common.exception.ApiException(org.springframework.http.HttpStatus.NOT_FOUND, "Job not found");
        }
        List<Map<String, Object>> runs = new ArrayList<>();
        synchronized (job) {
            job.runs.forEach(r -> runs.add(Map.of("started_at", r.startedAt(), "duration_ms", r.durationMs(), "status", r.status(),
                    "message", r.message())));
        }
        return Map.of("name", name, "runs", runs);
    }
}
