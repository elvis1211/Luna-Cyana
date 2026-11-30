package com.nexus.backend.task.repository;

import com.nexus.backend.task.entity.StaffTask;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.SqlParameterValue;
import org.springframework.stereotype.Repository;

/**
 * SQL cho ops.staff_task (S-03). Mọi thao tác đổi trạng thái là MỘT câu lệnh có điều kiện trạng thái,
 * để hai request đồng thời không cùng thắng (AC-01).
 */
@Repository
public class StaffTaskRepository {

    private static final String COLUMNS = """
            task_id, queue, task_type, ref_type, ref_id, status, assignee_id, claimed_at,
            lease_expires_at, sla_due_at, created_at, closed_at, result""";

    private static final RowMapper<StaffTask> MAPPER = StaffTaskRepository::map;

    private final JdbcTemplate jdbc;
    private final com.nexus.backend.task.config.TaskLeaseProperties properties;

    public StaffTaskRepository(JdbcTemplate jdbc, com.nexus.backend.task.config.TaskLeaseProperties properties) {
        this.jdbc = jdbc;
        this.properties = properties;
    }

    /**
     * Tạo task OPEN; nếu (task_type, ref_id) đã có task OPEN/IN_PROGRESS thì không tạo thêm và trả task đó.
     * lease_expires_at và sla_due_at để trống (AC-05).
     */
    public java.util.Map<Long, com.nexus.backend.task.service.StaffTaskService.TaskExtra> extras(List<Long> taskIds) {
        java.util.Map<Long, com.nexus.backend.task.service.StaffTaskService.TaskExtra> out = new java.util.HashMap<>();
        if (taskIds.isEmpty()) {
            return out;
        }
        jdbc.query("""
                select t.task_id, coalesce(p.full_name, u.user_name) as assignee_name, t.last_activity_at
                from ops.staff_task t
                left join identity.users u on u.user_id = t.assignee_id
                left join identity.profile p on p.user_id = t.assignee_id
                where t.task_id in (%s)""".formatted(String.join(",", java.util.Collections.nCopies(taskIds.size(), "?"))),
                (org.springframework.jdbc.core.RowCallbackHandler) rs -> out.put(rs.getLong("task_id"),
                new com.nexus.backend.task.service.StaffTaskService.TaskExtra(rs.getString("assignee_name"),
                        rs.getObject("last_activity_at", OffsetDateTime.class))),
                taskIds.toArray());
        return out;
    }

    public StaffTask insertOpenOrGetActive(String queue, String taskType, String refType, Long refId, OffsetDateTime now) {
        List<StaffTask> inserted = jdbc.query("""
                insert into ops.staff_task (queue, task_type, ref_type, ref_id, status, created_at)
                values (?, ?, ?, ?, 'OPEN', ?)
                on conflict (task_type, ref_id) where status in ('OPEN', 'IN_PROGRESS') do nothing
                returning %s
                """.formatted(COLUMNS), MAPPER, queue, taskType, refType, refId, now);
        if (!inserted.isEmpty()) {
            return inserted.get(0);
        }
        return jdbc.query("""
                select %s from ops.staff_task
                where task_type = ? and ref_id = ? and status in ('OPEN', 'IN_PROGRESS')
                """.formatted(COLUMNS), MAPPER, taskType, refId).get(0);
    }

    public Optional<StaffTask> findById(Long taskId) {
        return jdbc.query("select %s from ops.staff_task where task_id = ?".formatted(COLUMNS), MAPPER, taskId)
                .stream().findFirst();
    }

    /** Khoá dòng tới hết transaction (requireLease, release, complete). */
    public Optional<StaffTask> findByIdForUpdate(Long taskId) {
        return jdbc.query("select %s from ops.staff_task where task_id = ? for update".formatted(COLUMNS), MAPPER, taskId)
                .stream().findFirst();
    }

    /**
     * Nhận đúng task taskId nếu nó còn OPEN. Request đến sau chờ khoá dòng, rồi thấy status đã đổi nên 0 dòng.
     */
    public Optional<StaffTask> claimIfOpen(Long taskId, Long assigneeId, OffsetDateTime now, OffsetDateTime leaseExpiresAt) {
        return jdbc.query("""
                update ops.staff_task
                set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = ?, lease_expires_at = ?, last_activity_at = now()
                where task_id = ? and status = 'OPEN'
                returning %s
                """.formatted(COLUMNS), MAPPER, assigneeId, now, ts(leaseExpiresAt), taskId).stream().findFirst();
    }

    /**
     * Nhận task OPEN kế tiếp của hàng: hạn SLA gần nhất trước, rồi created_at, task_id (BR-TASK-04). FOR UPDATE SKIP LOCKED nằm trong
     * cùng câu UPDATE: hai request song song bỏ qua dòng người kia đang khoá nên không nhận trùng.
     */
    public Optional<StaffTask> claimOldestOpen(String queue, Long assigneeId, OffsetDateTime now, OffsetDateTime leaseExpiresAt) {
        return jdbc.query("""
                update ops.staff_task
                set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = ?, lease_expires_at = ?, last_activity_at = now()
                where task_id = (
                    select task_id from ops.staff_task
                    where queue = ? and status = 'OPEN'
                    order by sla_due_at nulls last, created_at, task_id
                    limit 1
                    for update skip locked)
                  and status = 'OPEN'
                returning %s
                """.formatted(COLUMNS), MAPPER, assigneeId, now, ts(leaseExpiresAt), queue).stream().findFirst();
    }

    /** Trả task về OPEN và xoá người nhận (release / thu hồi). Chỉ đổi khi vẫn IN_PROGRESS của assigneeId. */
    public int reopen(Long taskId, Long assigneeId) {
        return jdbc.update("""
                update ops.staff_task
                set status = 'OPEN', assignee_id = null, claimed_at = null, lease_expires_at = null
                where task_id = ? and status = 'IN_PROGRESS' and assignee_id = ?
                """, taskId, assigneeId);
    }

    /** Đóng task DONE (người gọi đã qua requireLease trong cùng transaction). */
    public int markDone(Long taskId, Long assigneeId, String result, OffsetDateTime now) {
        return jdbc.update("""
                update ops.staff_task
                set status = 'DONE', lease_expires_at = null, closed_at = ?, result = ?
                where task_id = ? and status = 'IN_PROGRESS' and assignee_id = ?
                """, now, result, taskId, assigneeId);
    }

    /** Task hết lease vừa được trả về OPEN: người giữ trước đó và thời điểm lease hết. */
    public record ExpiredLease(Long taskId, String queue, Long previousAssigneeId, OffsetDateTime leaseExpiresAt) {
    }

    /**
     * Trả tối đa batchSize task hết lease về OPEN. Chỉ quét task có lease_expires_at (hàng có lease);
     * SKIP LOCKED để không chờ task đang được người giữ thao tác.
     */
    public List<ExpiredLease> expireLeases(OffsetDateTime now, int batchSize) {
        return expireLeases(now, batchSize, null);
    }

    /**
     * Như {@link #expireLeases(OffsetDateTime, int)}, giới hạn vào một task khi taskId khác null (claim/requireLease).
     * Chỉ đổi status/assignee/claimed_at/lease_expires_at; created_at và sla_due_at giữ nguyên để thứ tự FIFO và SLA
     * không bị tính lại.
     */
    public List<ExpiredLease> expireLeases(OffsetDateTime now, int batchSize, Long taskId) {
        List<Object> args = new java.util.ArrayList<>();
        args.add(now);
        String onlyTask = "";
        if (taskId != null) {
            onlyTask = " and task_id = ?";
            args.add(taskId);
        }
        args.add(batchSize);
        return jdbc.query("""
                with expired as (
                    select task_id, assignee_id, lease_expires_at
                    from ops.staff_task
                    where status = 'IN_PROGRESS' and lease_expires_at is not null and lease_expires_at <= ?%s
                    order by lease_expires_at, task_id
                    limit ?
                    for update skip locked)
                update ops.staff_task t
                set status = 'OPEN', assignee_id = null, claimed_at = null, lease_expires_at = null
                from expired e
                where t.task_id = e.task_id
                returning t.task_id, t.queue, e.assignee_id, e.lease_expires_at
                """.formatted(onlyTask), (rs, i) -> new ExpiredLease(rs.getLong(1), rs.getString(2), rs.getLong(3),
                rs.getObject(4, OffsetDateTime.class)), args.toArray());
    }

    /** Lock the account before assigning tasks, in the same order as Admin account locking. */
    public boolean isUserLocked(Long userId) {
        List<Boolean> rows = jdbc.queryForList("select is_locked from identity.users where user_id = ? for update",
                Boolean.class, userId);
        return !rows.isEmpty() && Boolean.TRUE.equals(rows.get(0));
    }

    /** Người dùng thuộc nhóm queue và nhóm đó có quyền permissionCode (đọc DB nên đổi nhóm có hiệu lực ngay). */
    public boolean memberHasGroupPermission(Long userId, String queue, String permissionCode) {
        Boolean ok = jdbc.queryForObject("""
                select exists (
                    select 1
                    from identity.staff_group_member m
                    join identity.group_permission gp on gp.group_code = m.group_code
                    join identity.permission p on p.permission_id = gp.permission_id
                    where m.user_id = ? and m.group_code = ? and p.code = ?)
                """, Boolean.class, userId, queue, permissionCode);
        return Boolean.TRUE.equals(ok);
    }

    /** Mã nhóm (= hàng đợi) mà user thuộc về và nhóm đó có quyền permissionCode, sắp xếp ổn định. */
    public List<String> queuesWithGroupPermission(Long userId, String permissionCode) {
        return jdbc.queryForList("""
                select distinct m.group_code
                from identity.staff_group_member m
                join identity.group_permission gp on gp.group_code = m.group_code
                join identity.permission p on p.permission_id = gp.permission_id
                where m.user_id = ? and p.code = ?
                order by m.group_code""", String.class, userId, permissionCode);
    }

    /**
     * Điều kiện xem task. allScope: toàn hệ thống. Ngược lại: task OPEN của visibleQueues hoặc task giao cho viewerId.
     * withColleagues (bộ lọc "Của đồng nghiệp"/"Tất cả", v0.8 mục 3.5): thấy cả task đồng nghiệp trong nhóm đang giữ (chỉ đọc).
     */
    private static void appendVisibility(StringBuilder sql, List<Object> args, boolean allScope, Long viewerId,
                                         List<String> visibleQueues, boolean withColleagues) {
        if (allScope) {
            return;
        }
        sql.append(" and (t.assignee_id = ?");
        args.add(viewerId);
        if (!visibleQueues.isEmpty()) {
            sql.append(withColleagues ? " or (t.status in ('OPEN', 'IN_PROGRESS') and t.queue in (" : " or (t.status = 'OPEN' and t.queue in (")
                    .append(String.join(", ", java.util.Collections.nCopies(visibleQueues.size(), "?")))
                    .append("))");
            args.addAll(visibleQueues);
        }
        sql.append(")");
    }

    /** Một trang task theo phạm vi, lọc tuỳ chọn queue/status/assignee, cũ nhất trước (FIFO, AC-07). */
    public List<StaffTask> search(boolean allScope, Long viewerId, List<String> visibleQueues, String queue,
                                  String status, Long assigneeId, int limit, long offset) {
        return search(allScope, viewerId, visibleQueues, queue, status, assigneeId, null, limit, offset);
    }

    /** scope: null (mặc định cũ: task OPEN của nhóm và task của mình), UNCLAIMED, MINE, COLLEAGUES, ALL */
    public List<StaffTask> search(boolean allScope, Long viewerId, List<String> visibleQueues, String queue,
                                  String status, Long assigneeId, String scope, int limit, long offset) {
        StringBuilder sql = new StringBuilder("select " + COLUMNS + " from ops.staff_task t where true");
        List<Object> args = new java.util.ArrayList<>();
        appendFilters(sql, args, allScope, viewerId, visibleQueues, queue, status, assigneeId, scope);
        // BR-TASK-04: hạn SLA gần nhất trước, bằng nhau thì task tạo sớm hơn trước
        sql.append(" order by t.sla_due_at nulls last, t.created_at, t.task_id limit ? offset ?");
        args.add(limit);
        args.add(offset);
        return jdbc.query(sql.toString(), MAPPER, args.toArray());
    }

    public long count(boolean allScope, Long viewerId, List<String> visibleQueues, String queue, String status,
                      Long assigneeId) {
        return count(allScope, viewerId, visibleQueues, queue, status, assigneeId, null);
    }

    public long count(boolean allScope, Long viewerId, List<String> visibleQueues, String queue, String status,
                      Long assigneeId, String scope) {
        StringBuilder sql = new StringBuilder("select count(*) from ops.staff_task t where true");
        List<Object> args = new java.util.ArrayList<>();
        appendFilters(sql, args, allScope, viewerId, visibleQueues, queue, status, assigneeId, scope);
        Long n = jdbc.queryForObject(sql.toString(), Long.class, args.toArray());
        return n == null ? 0 : n;
    }

    /**
     * Task IN_PROGRESS cần Admin để mắt: lease đã hết, hoặc hàng không lease không có thao tác từ idle-alert-after trở lên.
     * Một tham số "?" là số giây; dùng chung cho bộ đếm theo hàng và phạm vi STALE.
     */
    static final String STALE = """
            t.status = 'IN_PROGRESS' and (t.lease_expires_at <= now()
                or (t.lease_expires_at is null and coalesce(t.last_activity_at, t.claimed_at) <= now() - ? * interval '1 second'))""";

    private void appendFilters(StringBuilder sql, List<Object> args, boolean allScope, Long viewerId,
                                      List<String> visibleQueues, String queue, String status, Long assigneeId, String scope) {
        appendVisibility(sql, args, allScope, viewerId, visibleQueues,
                "COLLEAGUES".equals(scope) || "ALL".equals(scope) || "STALE".equals(scope));
        if (scope != null) {
            switch (scope) {
                case "UNCLAIMED" -> sql.append(" and t.status = 'OPEN'");
                case "MINE" -> {
                    sql.append(" and t.status = 'IN_PROGRESS' and t.assignee_id = ?");
                    args.add(viewerId);
                }
                case "COLLEAGUES" -> {
                    sql.append(" and t.status = 'IN_PROGRESS' and t.assignee_id <> ?");
                    args.add(viewerId);
                }
                case "STALE" -> {
                    sql.append(" and ").append(STALE);
                    args.add(properties.getIdleAlertAfter().toSeconds());
                }
                default -> sql.append(" and t.status in ('OPEN', 'IN_PROGRESS')");
            }
        }
        if (queue != null) {
            sql.append(" and t.queue = ?");
            args.add(queue);
        }
        if (status != null) {
            sql.append(" and t.status = ?");
            args.add(status);
        }
        if (assigneeId != null) {
            sql.append(" and t.assignee_id = ?");
            args.add(assigneeId);
        }
    }

    /** Số task theo hàng: OPEN, IN_PROGRESS (toàn hàng) và IN_PROGRESS của viewerId. */
    /** stale: task IN_PROGRESS cần Admin để mắt (lease đã hết, hoặc hàng không lease im lặng từ idleSeconds trở lên). */
    public record QueueCount(String queue, long open, long inProgress, long mine, long stale) {
        public QueueCount(String queue, long open, long inProgress, long mine) {
            this(queue, open, inProgress, mine, 0);
        }
    }

    /**
     * Đếm theo hàng ngay trong DB (không giới hạn trang), nên Tổng quan Admin không bỏ sót task bị giữ lâu nằm ngoài trang đầu.
     */
    public List<QueueCount> countByQueue(List<String> queues, Long viewerId, long idleSeconds) {
        if (queues.isEmpty()) {
            return List.of();
        }
        List<Object> args = new java.util.ArrayList<>();
        args.add(viewerId);
        args.add(idleSeconds);
        args.addAll(queues);
        return jdbc.query("""
                select queue,
                       count(*) filter (where status = 'OPEN'),
                       count(*) filter (where status = 'IN_PROGRESS'),
                       count(*) filter (where status = 'IN_PROGRESS' and assignee_id = ?),
                       count(*) filter (where %s)
                from ops.staff_task t
                where status in ('OPEN', 'IN_PROGRESS') and queue in (%s)
                group by queue""".formatted(STALE, String.join(", ", java.util.Collections.nCopies(queues.size(), "?"))),
                (rs, i) -> new QueueCount(rs.getString(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5)),
                args.toArray());
    }

    /** Task vừa được thu hồi về OPEN: hàng và người giữ trước đó. */
    public record ReleasedTask(Long taskId, String queue, Long previousAssigneeId) {
    }

    /** Thu hồi về OPEN mọi task IN_PROGRESS của assigneeId ở hàng KHÔNG thuộc keepQueues (rỗng = mọi hàng). */
    public List<ReleasedTask> reopenByAssigneeOutside(Long assigneeId, java.util.Collection<String> keepQueues) {
        StringBuilder sql = new StringBuilder("""
                with target as (
                    select task_id, assignee_id from ops.staff_task
                    where status = 'IN_PROGRESS' and assignee_id = ?""");
        List<Object> args = new java.util.ArrayList<>();
        args.add(assigneeId);
        if (!keepQueues.isEmpty()) {
            sql.append(" and queue not in (")
                    .append(String.join(", ", java.util.Collections.nCopies(keepQueues.size(), "?"))).append(")");
            args.addAll(keepQueues);
        }
        sql.append("""
                    for update)
                update ops.staff_task t
                set status = 'OPEN', assignee_id = null, claimed_at = null, lease_expires_at = null
                from target x
                where t.task_id = x.task_id
                returning t.task_id, t.queue, x.assignee_id""");
        return jdbc.query(sql.toString(), (rs, i) -> new ReleasedTask(rs.getLong(1), rs.getString(2), rs.getLong(3)),
                args.toArray());
    }

    /** Admin thu hồi: IN_PROGRESS => OPEN bất kể người giữ (dòng đã khoá bởi findByIdForUpdate). */
    public int reopenAny(Long taskId) {
        return jdbc.update("""
                update ops.staff_task
                set status = 'OPEN', assignee_id = null, claimed_at = null, lease_expires_at = null
                where task_id = ? and status = 'IN_PROGRESS'""", taskId);
    }

    /** Số task IN_PROGRESS của userId ở các hàng có giới hạn (không tính unlimitedQueues) */
    public int countHeldLimited(Long userId, java.util.Collection<String> unlimitedQueues) {
        StringBuilder sql = new StringBuilder("select count(*) from ops.staff_task where status = 'IN_PROGRESS' and assignee_id = ?");
        List<Object> args = new java.util.ArrayList<>(List.of(userId));
        if (!unlimitedQueues.isEmpty()) {
            sql.append(" and upper(queue) not in (")
                    .append(String.join(", ", java.util.Collections.nCopies(unlimitedQueues.size(), "upper(?)"))).append(")");
            args.addAll(unlimitedQueues);
        }
        Integer n = jdbc.queryForObject(sql.toString(), Integer.class, args.toArray());
        return n == null ? 0 : n;
    }

    /** Người giữ vừa thao tác trên task (dùng cho cảnh báo 24 giờ không hoạt động) */
    public int touch(Long taskId) {
        return jdbc.update("update ops.staff_task set last_activity_at = now() where task_id = ? and status = 'IN_PROGRESS'", taskId);
    }

    /** Admin giao task OPEN/IN_PROGRESS cho assigneeId; lease tính lại từ lúc giao. */
    public int assign(Long taskId, Long assigneeId, OffsetDateTime now, OffsetDateTime leaseExpiresAt) {
        return jdbc.update("""
                update ops.staff_task
                set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = ?, lease_expires_at = ?, last_activity_at = now()
                where task_id = ? and status in ('OPEN', 'IN_PROGRESS')""",
                assigneeId, now, ts(leaseExpiresAt), taskId);
    }

    private static SqlParameterValue ts(OffsetDateTime value) {
        return new SqlParameterValue(Types.TIMESTAMP_WITH_TIMEZONE, value);
    }

    private static StaffTask map(ResultSet rs, int rowNum) throws SQLException {
        return new StaffTask(
                rs.getLong("task_id"),
                rs.getString("queue"),
                rs.getString("task_type"),
                rs.getString("ref_type"),
                rs.getLong("ref_id"),
                rs.getString("status"),
                rs.getObject("assignee_id", Long.class),
                rs.getObject("claimed_at", OffsetDateTime.class),
                rs.getObject("lease_expires_at", OffsetDateTime.class),
                rs.getObject("sla_due_at", OffsetDateTime.class),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getObject("closed_at", OffsetDateTime.class),
                rs.getString("result"));
    }
}
