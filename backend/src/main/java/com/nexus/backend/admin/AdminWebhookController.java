package com.nexus.backend.admin;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.payment.service.VnpayIpnRouter;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsJdbc;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.ObjectMapper;

/** Trang Admin "Webhook": nhật ký VNPAY IPN, thống kê 24 giờ, phát lại lần xử lý lỗi (FAILED). GHN đang demo nên chưa có callback. */
@RestController
@RequestMapping("/api/v1/admin/webhooks")
@Tag(name = "Admin Webhooks", description = "Nhật ký và phát lại webhook đối tác")
public class AdminWebhookController {

    public static final String PREFIX = "WHK";

    private final JdbcTemplate jdbc;
    private final VnpayIpnRouter router;
    private final com.nexus.backend.audit.service.AuditService audit;
    private final ObjectMapper json = new ObjectMapper();

    public AdminWebhookController(OpsJdbc opsJdbc, VnpayIpnRouter router, com.nexus.backend.audit.service.AuditService audit) {
        this.jdbc = opsJdbc.template();
        this.router = router;
        this.audit = audit;
    }

    @Operation(summary = "Thống kê 24 giờ: tổng, so với 24 giờ trước, đỉnh mỗi phút, tỉ lệ chữ ký hợp lệ, lỗi theo nguồn, trùng lặp")
    @GetMapping("/summary")
    public Map<String, Object> summary() {
        Map<String, Object> s = jdbc.queryForMap("""
                select count(*) filter (where received_at >= now() - interval '24 hours') as total,
                       count(*) filter (where received_at >= now() - interval '48 hours' and received_at < now() - interval '24 hours') as previous,
                       count(*) filter (where received_at >= now() - interval '24 hours' and signature_valid) as verified,
                       count(*) filter (where received_at >= now() - interval '24 hours' and not signature_valid) as mismatch,
                       count(*) filter (where received_at >= now() - interval '24 hours' and result = 'FAILED') as failed,
                       count(*) filter (where received_at >= now() - interval '24 hours' and result = 'FAILED' and source = 'VNPAY') as failed_vnpay,
                       count(*) filter (where received_at >= now() - interval '24 hours' and result = 'FAILED' and source = 'GHN') as failed_ghn,
                       count(*) filter (where received_at >= now() - interval '24 hours' and result = 'DUPLICATE') as deduped
                from ops.webhook_event""");
        List<Map<String, Object>> peak = jdbc.queryForList("""
                select date_trunc('minute', received_at) as minute, count(*) as n from ops.webhook_event
                where received_at >= now() - interval '24 hours' group by 1 order by n desc, minute desc limit 1""");
        long total = ((Number) s.get("total")).longValue();
        long previous = ((Number) s.get("previous")).longValue();
        long verified = ((Number) s.get("verified")).longValue();
        return map(
                "total_24h", total,
                "change_rate", previous == 0 ? 0 : (double) (total - previous) / previous,
                "peak_per_minute", peak.isEmpty() ? 0 : peak.get(0).get("n"),
                "peak_at", peak.isEmpty() ? null : peak.get(0).get("minute"),
                "verified_rate", total == 0 ? 0 : (double) verified / total,
                "verified_count", verified,
                "signature_mismatch", s.get("mismatch"),
                "failed", s.get("failed"),
                "failed_by_source", map("VNPAY", s.get("failed_vnpay"), "GHN", s.get("failed_ghn")),
                "deduped", s.get("deduped"));
    }

    @Operation(summary = "Nhật ký webhook; lọc keyword (mã giao dịch), source, result, date (yyyy-mm-dd giờ Việt Nam)")
    @GetMapping
    public Map<String, Object> list(@RequestParam(required = false) String keyword, @RequestParam(required = false) String source,
                                    @RequestParam(required = false) String result, @RequestParam(required = false) String date,
                                    @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        String src = Ops.oneOf(Ops.upper(source), "source", List.of("VNPAY", "GHN"));
        String res = Ops.oneOf(Ops.upper(result), "result", List.of("SUCCESS", "DUPLICATE", "FAILED", "REJECTED"));
        LocalDate day = null;
        if (Ops.blankToNull(date) != null) {
            try {
                day = LocalDate.parse(date.trim());
            } catch (DateTimeParseException e) {
                throw Ops.badRequest("date must be yyyy-mm-dd");
            }
        }
        String kw = Ops.blankToNull(keyword);
        // Khoảng trắng đầu: text block bỏ thụt lề nên phải tự thêm trước khi nối chuỗi
        String where = " " + """
                 where (cast(? as varchar) is null or reference ilike '%' || cast(? as varchar) || '%')
                   and (cast(? as date) is null or (received_at at time zone 'Asia/Ho_Chi_Minh')::date = cast(? as date))""";
        Object[] base = {kw, kw, day, day};
        Map<String, Object> counts = jdbc.queryForMap("""
                select count(*) as all_count, count(*) filter (where result = 'FAILED') as failed,
                       count(*) filter (where source = 'VNPAY') as vnpay, count(*) filter (where source = 'GHN') as ghn
                from ops.webhook_event """ + where, base);
        String filtered = where + " and (cast(? as varchar) is null or source = ?) and (cast(? as varchar) is null or result = ?)";
        Object[] args = {kw, kw, day, day, src, src, res, res};
        long total = jdbc.queryForObject("select count(*) from ops.webhook_event " + filtered, Long.class, args);
        int p = Ops.page(page);
        int z = Ops.size(size);
        List<Object> withPage = new ArrayList<>(java.util.Arrays.asList(args)); // args có thể chứa null
        withPage.add(z);
        withPage.add((p - 1) * z);
        List<Map<String, Object>> data = new ArrayList<>();
        for (Map<String, Object> e : jdbc.queryForList("select * from ops.webhook_event " + filtered
                + " order by received_at desc, event_id desc limit ? offset ?", withPage.toArray())) {
            data.add(view(e));
        }
        return map("data", data, "pagination", Ops.pagination(p, z, total),
                "counts", map("all", counts.get("all_count"), "failed", counts.get("failed"), "vnpay", counts.get("vnpay"), "ghn", counts.get("ghn")));
    }

    @Operation(summary = "Phát lại một sự kiện FAILED với đúng payload đã nhận (xử lý idempotent nên không ghi nhận hai lần)")
    @PostMapping("/{eventId}/replay")
    public Map<String, Object> replay(@AuthenticationPrincipal com.nexus.backend.common.security.AuthenticatedUser user, @PathVariable String eventId) {
        long id = Ops.parse(PREFIX, eventId);
        Map<String, Object> outcome = router.replay(id);
        audit.record(user.userId(), "WEBHOOK_REPLAYED", "WEBHOOK", Ops.id(PREFIX, id), null, null, map("result", "FAILED"),
                map("result", outcome.get("result")));
        return view(jdbc.queryForMap("select * from ops.webhook_event where event_id = ?", id));
    }

    private Map<String, Object> view(Map<String, Object> e) {
        String result = (String) e.get("result");
        return map(
                "event_id", Ops.id(PREFIX, ((Number) e.get("event_id")).longValue()),
                "source", e.get("source"),
                "event_type", e.get("event_type"),
                "description", "SUCCESS".equals(result) ? "Đã xử lý" : "DUPLICATE".equals(result) ? "Đã ghi nhận trước đó, bỏ qua"
                        : "REJECTED".equals(result) ? "Sai chữ ký / số tiền / mã giao dịch" : "Lỗi xử lý, phát lại được",
                "reference", e.get("reference"),
                "received_at", e.get("received_at"),
                "http_method", e.get("http_method"),
                "endpoint", e.get("endpoint"),
                "source_ip", e.get("source_ip"),
                "signature_valid", e.get("signature_valid"),
                "idempotency_key", e.get("reference"),
                "result", result,
                "response_code", e.get("response_code"),
                "result_note", e.get("result_note"),
                "attempts", e.get("attempts"),
                "last_attempt_at", e.get("last_attempt_at"),
                "payload", json.readValue(e.get("payload").toString(), Map.class));
    }
}
