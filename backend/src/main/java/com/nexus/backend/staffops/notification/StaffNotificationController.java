package com.nexus.backend.staffops.notification;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.staffops.common.Ops;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Thông báo công việc của Staff (SCRUM-558): danh sách mới nhất trước, số chưa đọc, đánh dấu đã đọc.
 * Mỗi người chỉ thấy và đánh dấu thông báo của chính mình (AC-03). Thông báo do StaffWorkGenerator sinh.
 */
@RestController
@RequestMapping("/api/v1/staff/notifications")
@Tag(name = "Staff Notification", description = "Thông báo công việc của Staff")
@PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
public class StaffNotificationController {

    private final JdbcTemplate jdbc;

    public StaffNotificationController(com.nexus.backend.staffops.common.OpsJdbc opsJdbc) {
        this.jdbc = opsJdbc.template();
    }

    @Operation(summary = "Thông báo của người gọi, mới nhất trước; page bắt đầu từ 1")
    @GetMapping
    @Transactional(readOnly = true)
    public Map<String, Object> list(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam(required = false) Integer page,
                                    @RequestParam(required = false) Integer size, @RequestParam(name = "unread_only", required = false) Boolean unreadOnly) {
        int p = Ops.page(page);
        int s = Ops.size(size);
        boolean unread = Boolean.TRUE.equals(unreadOnly);
        String filter = unread ? " and read_at is null" : "";
        long total = jdbc.queryForObject("select count(*) from ops.staff_notification where user_id = ?" + filter, Long.class, user.userId());
        List<Map<String, Object>> data = jdbc.query("select * from ops.staff_notification where user_id = ?" + filter
                + " order by created_at desc, notification_id desc limit ? offset ?", (rs, i) -> map(
                "notification_id", Ops.id(Ops.NOTIFICATION, rs.getLong("notification_id")),
                "kind", rs.getString("kind"),
                "title", rs.getString("title"),
                "body", rs.getString("body"),
                "link", rs.getString("link"),
                "created_at", rs.getObject("created_at", OffsetDateTime.class),
                "read", rs.getObject("read_at") != null), user.userId(), s, (long) (p - 1) * s);
        return map("data", data, "pagination", Ops.pagination(p, s, total), "unread_count", unreadCount(user.userId()));
    }

    @GetMapping("/unread-count")
    @Transactional(readOnly = true)
    public Map<String, Object> unread(@AuthenticationPrincipal AuthenticatedUser user) {
        return map("unread_count", unreadCount(user.userId()));
    }

    @PostMapping("/{notificationId}/read")
    @Transactional
    public Map<String, Object> read(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String notificationId) {
        long id = Ops.parse(Ops.NOTIFICATION, notificationId);
        // Thông báo của người khác trả 404 như không tồn tại
        if (jdbc.queryForObject("select count(*) from ops.staff_notification where notification_id = ? and user_id = ?",
                Integer.class, id, user.userId()) == 0) {
            throw Ops.notFound();
        }
        jdbc.update("update ops.staff_notification set read_at = coalesce(read_at, now()) where notification_id = ?", id);
        return map("notification_id", Ops.id(Ops.NOTIFICATION, id), "read", true, "unread_count", unreadCount(user.userId()));
    }

    @PostMapping("/read-all")
    @Transactional
    public Map<String, Object> readAll(@AuthenticationPrincipal AuthenticatedUser user) {
        int updated = jdbc.update("update ops.staff_notification set read_at = now() where user_id = ? and read_at is null", user.userId());
        return map("updated", updated, "unread_count", 0);
    }

    private long unreadCount(long userId) {
        return jdbc.queryForObject("select count(*) from ops.staff_notification where user_id = ? and read_at is null", Long.class, userId);
    }
}
