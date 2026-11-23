package com.nexus.backend.admin;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Trang Admin "Tác vụ nền": chỉ xem (không bật/tắt hay chạy tay job). */
@RestController
@RequestMapping("/api/v1/admin/jobs")
@Tag(name = "Admin Jobs", description = "Giám sát tác vụ nền @Scheduled")
public class AdminJobController {

    private final JobMonitor monitor;

    public AdminJobController(JobMonitor monitor) {
        this.monitor = monitor;
    }

    @Operation(summary = "Mọi job đang bật: chu kỳ, lần chạy gần nhất, thời lượng, trạng thái OK / LAGGING / FAILED / NOT_RUN")
    @GetMapping
    public Map<String, Object> list() {
        return monitor.list();
    }

    @Operation(summary = "Các lần chạy gần nhất của một job (giữ trong bộ nhớ từ lần khởi động)")
    @GetMapping("/{name}/runs")
    public Map<String, Object> runs(@PathVariable String name) {
        return monitor.runs(name);
    }
}
