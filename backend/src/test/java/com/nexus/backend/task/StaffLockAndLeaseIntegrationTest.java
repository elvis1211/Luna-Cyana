package com.nexus.backend.task;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffgroup.dto.StaffCountSummaryResponse;
import com.nexus.backend.staffgroup.dto.StaffGroupPolicyListResponse;
import com.nexus.backend.staffgroup.dto.StaffLockResponse;
import com.nexus.backend.staffgroup.service.StaffGroupService;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

/**
 * Task hết lease hiện lại ngay (AC-01) và Admin khoá / mở khoá Staff (AC-02 → AC-04) trên PostgreSQL local.
 * Scheduler để 1 giờ để chắc chắn task về OPEN là nhờ list/claim chứ không nhờ scheduler. Mọi ca rollback.
 */
@SpringBootTest(properties = "app.task.lease-check-interval-ms=3600000")
@Transactional
class StaffLockAndLeaseIntegrationTest {

    private static final AtomicLong REF = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1000 + 700);

    @Autowired
    private StaffTaskService service;
    @Autowired
    private StaffGroupService staffGroupService;
    @Autowired
    private JdbcTemplate jdbc;

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private long user(String role, String... groups) {
        String name = "zq-lock-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject(
                "insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.com");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?",
                id, role);
        for (String g : groups) {
            jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, ?)", id, g);
        }
        return id;
    }

    private long staff(String... groups) {
        return user("STAFF", groups);
    }

    private long admin() {
        long id = user("ADMIN");
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(new AuthenticatedUser(id), null, List.of()));
        return id;
    }

    private StaffTask open(String type) {
        return service.open(type, "PRODUCT", REF.incrementAndGet());
    }

    private Map<String, Object> row(long taskId) {
        return jdbc.queryForMap("select status, assignee_id, created_at, sla_due_at from ops.staff_task where task_id = ?",
                taskId);
    }

    private void expireLease(long taskId) {
        jdbc.update("update ops.staff_task set lease_expires_at = now() - interval '30 seconds' where task_id = ?", taskId);
    }

    private static void assertStatus(HttpStatus expected, ApiException ex) {
        assertEquals(expected, ex.getStatus(), ex.getMessage());
    }

    // ------------------------------------------------------------------ AC-01: lease hết hạn hiện lại ngay

    @Test
    @DisplayName("AC-01: lease hết hạn thì task hiện lại OPEN ngay khi người khác mở danh sách, giữ created_at/sla_due_at")
    void expiredLeaseReappearsOnList() {
        long a = staff(TaskTypes.REVIEW);
        long b = staff(TaskTypes.REVIEW);
        StaffTask task = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), a);
        jdbc.update("update ops.staff_task set sla_due_at = now() + interval '1 day' where task_id = ?", task.taskId());
        Map<String, Object> before = row(task.taskId());
        expireLease(task.taskId());

        List<StaffTask> seen = service.list(b, false, TaskTypes.REVIEW, null, 1, 100).items();
        StaffTask reopened = seen.stream().filter(t -> t.taskId().equals(task.taskId())).findFirst().orElse(null);
        assertNotNull(reopened, "task hết lease phải hiện lại trong hàng đợi của người khác");
        assertEquals(StaffTask.OPEN, reopened.status());
        assertNull(reopened.assigneeId());
        assertNull(reopened.leaseExpiresAt());

        Map<String, Object> after = row(task.taskId());
        assertEquals(before.get("created_at"), after.get("created_at"), "không reset created_at");
        assertEquals(before.get("sla_due_at"), after.get("sla_due_at"), "không reset sla_due_at");
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from audit.audit_log
                where action = 'TASK_LEASE_EXPIRED' and target_id = ? and actor_id = ?""",
                Long.class, StaffTaskService.publicId(task.taskId()), a));

        // người cũ thao tác => 409
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.requireLease(task.taskId(), a)));
    }

    @Test
    @DisplayName("AC-01: claim thẳng task vừa hết lease được ngay, không chờ scheduler")
    void claimExpiredTaskDirectly() {
        long a = staff(TaskTypes.REVIEW);
        long b = staff(TaskTypes.REVIEW);
        StaffTask task = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), a);
        OffsetDateTime createdAt = task.createdAt();
        expireLease(task.taskId());

        StaffTask claimed = service.claim(task.taskId(), b);
        assertEquals(StaffTask.IN_PROGRESS, claimed.status());
        assertEquals(b, claimed.assigneeId());
        assertEquals(createdAt, claimed.createdAt());
        assertNotNull(claimed.leaseExpiresAt());
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.requireLease(task.taskId(), a)));
        assertEquals(task.taskId(), service.requireLease(task.taskId(), b).taskId());
    }

    @Test
    @DisplayName("AC-01: summary và mine cũng thấy ngay task hết lease đã về OPEN")
    void expiredLeaseLeavesMine() {
        long a = staff(TaskTypes.REVIEW);
        StaffTask task = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), a);
        expireLease(task.taskId());

        assertFalse(service.mine(a, 1, 100).items().stream().anyMatch(t -> t.taskId().equals(task.taskId())));
        assertEquals(StaffTask.OPEN, row(task.taskId()).get("status"));
    }

    // ------------------------------------------------------------------ AC-02/AC-03: khoá / mở khoá

    @Test
    @DisplayName("AC-02: khoá Staff đang giữ task thì task về OPEN ngay, có audit; token cũ thao tác task nhận 409")
    void lockReleasesTasksImmediately() {
        long adminId = admin();
        long s = staff(TaskTypes.REVIEW, TaskTypes.OPERATIONS);
        long other = staff(TaskTypes.REVIEW);
        StaffTask review = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), s);
        StaffTask inbound = service.claim(open(TaskTypes.INBOUND_RECEIVE).taskId(), s);
        Object createdAtRow = row(review.taskId()).get("created_at");

        StaffLockResponse res = staffGroupService.setLocked(adminId, s, true, "Nghỉ việc");
        assertTrue(res.locked());
        assertEquals(2, res.releasedTasks());
        assertEquals(PublicId.format(PublicId.USER, s), res.userId());
        assertEquals(Boolean.TRUE, jdbc.queryForObject("select is_locked from identity.users where user_id = ?",
                Boolean.class, s));

        for (StaffTask t : List.of(review, inbound)) {
            Map<String, Object> r = row(t.taskId());
            assertEquals(StaffTask.OPEN, r.get("status"));
            assertNull(r.get("assignee_id"));
            assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.requireLease(t.taskId(), s)));
            assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.release(t.taskId(), s)));
            assertEquals(1, jdbc.queryForObject("""
                    select count(*) from audit.audit_log
                    where action = 'TASK_RELEASED' and target_id = ? and actor_id = ?""",
                    Long.class, StaffTaskService.publicId(t.taskId()), adminId));
        }
        assertEquals(createdAtRow, row(review.taskId()).get("created_at"), "không reset created_at");
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from audit.audit_log
                where action = 'STAFF_LOCKED' and target_type = 'USER' and target_id = ? and actor_id = ?
                  and reason = 'Nghỉ việc' and after_data ->> 'released_tasks' = '2'""",
                Long.class, PublicId.format(PublicId.USER, s), adminId));

        // Token cũ còn hạn cũng không nhận được task mới
        ApiException claimAgain = assertThrows(ApiException.class, () -> service.claim(review.taskId(), s));
        assertStatus(HttpStatus.FORBIDDEN, claimAgain);
        assertEquals(StaffTaskService.ACCOUNT_LOCKED, claimAgain.getMessage());
        assertStatus(HttpStatus.FORBIDDEN, assertThrows(ApiException.class,
                () -> service.claimNext(TaskTypes.REVIEW, s)));
        // Admin cũng không giao được task cho Staff bị khoá
        assertStatus(HttpStatus.UNPROCESSABLE_CONTENT, assertThrows(ApiException.class,
                () -> service.reassign(review.taskId(), adminId, s, null)));
        // Người khác nhận lại được ngay
        assertEquals(other, service.claim(review.taskId(), other).assigneeId());
    }

    @Test
    @DisplayName("AC-02: khoá thì refresh token đang hoạt động bị thu hồi")
    void lockRevokesRefreshTokens() {
        long adminId = admin();
        long s = staff(TaskTypes.SUPPORT);
        jdbc.update("""
                insert into identity.refresh_token (user_id, token_hash, expires_at)
                values (?, ?, now() + interval '7 days')""", s, UUID.randomUUID().toString());

        staffGroupService.setLocked(adminId, s, true, null);

        assertEquals(0, jdbc.queryForObject(
                "select count(*) from identity.refresh_token where user_id = ? and revoked_at is null", Long.class, s));
    }

    @Test
    @DisplayName("AC-03: mở khoá được, có audit STAFF_UNLOCKED và nhận task lại được")
    void unlock() {
        long adminId = admin();
        long s = staff(TaskTypes.REVIEW);
        staffGroupService.setLocked(adminId, s, true, "Tạm khoá");

        StaffLockResponse res = staffGroupService.setLocked(adminId, s, false, "Đã xác minh");
        assertFalse(res.locked());
        assertEquals(0, res.releasedTasks());
        assertEquals(Boolean.FALSE, jdbc.queryForObject("select is_locked from identity.users where user_id = ?",
                Boolean.class, s));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from audit.audit_log
                where action = 'STAFF_UNLOCKED' and target_id = ? and reason = 'Đã xác minh'
                  and before_data ->> 'is_locked' = 'true'""",
                Long.class, PublicId.format(PublicId.USER, s)));
        StaffTask task = open(TaskTypes.PRODUCT_REVIEW);
        assertEquals(s, service.claim(task.taskId(), s).assigneeId());
    }

    @Test
    @DisplayName("AC-03: thiếu locked => 400; user không phải STAFF hoặc không tồn tại => 404")
    void lockValidation() {
        long adminId = admin();
        long s = staff(TaskTypes.REVIEW);
        assertStatus(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class,
                () -> staffGroupService.setLocked(adminId, s, null, "x")));
        assertStatus(HttpStatus.NOT_FOUND, assertThrows(ApiException.class,
                () -> staffGroupService.setLocked(adminId, adminId, true, "x")));
        assertStatus(HttpStatus.NOT_FOUND, assertThrows(ApiException.class,
                () -> staffGroupService.setLocked(adminId, Long.MAX_VALUE, true, "x")));
    }

    // ------------------------------------------------------------------ AC-04: số liệu khớp dữ liệu thật

    @Test
    @DisplayName("AC-04: summary khớp số Staff thật theo nhóm và số đang bị khoá")
    void summaryMatchesData() {
        long adminId = admin();
        StaffCountSummaryResponse before = staffGroupService.summary();
        long s1 = staff(TaskTypes.REVIEW);
        staff(TaskTypes.REVIEW, TaskTypes.FINANCE);
        staffGroupService.setLocked(adminId, s1, true, "x");

        StaffCountSummaryResponse after = staffGroupService.summary();
        assertEquals(before.total() + 2, after.total());
        assertEquals(before.locked() + 1, after.locked());
        assertEquals(after.total() - after.locked(), after.active());
        assertEquals(jdbc.queryForObject("""
                select count(*) from identity.users u
                where exists (select 1 from identity.role_user ru join identity.role r on r.role_id = ru.role_id
                              where ru.user_id = u.user_id and r.role_name = 'STAFF')""", Long.class), after.total());

        Map<String, StaffCountSummaryResponse.GroupCount> was = before.groups().stream()
                .collect(Collectors.toMap(StaffCountSummaryResponse.GroupCount::groupCode, g -> g));
        Map<String, StaffCountSummaryResponse.GroupCount> now = after.groups().stream()
                .collect(Collectors.toMap(StaffCountSummaryResponse.GroupCount::groupCode, g -> g));
        assertTrue(now.keySet().containsAll(TaskTypes.QUEUES), "đủ 5 nhóm");
        assertEquals(was.get(TaskTypes.REVIEW).total() + 2, now.get(TaskTypes.REVIEW).total());
        assertEquals(was.get(TaskTypes.REVIEW).locked() + 1, now.get(TaskTypes.REVIEW).locked());
        assertEquals(was.get(TaskTypes.FINANCE).total() + 1, now.get(TaskTypes.FINANCE).total());
        assertEquals(was.get(TaskTypes.FINANCE).locked(), now.get(TaskTypes.FINANCE).locked());
    }

    @Test
    @DisplayName("AC-04: staff-groups trả 5 nhóm kèm quyền và scope đúng như identity.group_permission")
    void groupPoliciesMatchData() {
        List<StaffGroupPolicyListResponse.Group> groups = staffGroupService.groupPolicies().groups();
        assertTrue(groups.stream().map(StaffGroupPolicyListResponse.Group::groupCode).toList()
                .containsAll(TaskTypes.QUEUES));
        for (StaffGroupPolicyListResponse.Group g : groups) {
            List<String> expected = jdbc.queryForList("""
                    select p.code from identity.group_permission gp
                    join identity.permission p on p.permission_id = gp.permission_id
                    where gp.group_code = ? order by p.code""", String.class, g.groupCode());
            assertEquals(expected, g.permissions(), g.groupCode());
            assertEquals(expected.size(), g.permissionScopes().size());
            long allScopes = jdbc.queryForObject(
                    "select count(*) from identity.group_permission where group_code = ? and scope = 'ALL'",
                    Long.class, g.groupCode());
            assertEquals(allScopes > 0 ? "ALL" : "ASSIGNED", g.scope());
            assertNull(g.maxConcurrentTasks());
        }
        StaffGroupPolicyListResponse.Group review = groups.stream()
                .filter(g -> g.groupCode().equals(TaskTypes.REVIEW)).findFirst().orElseThrow();
        assertTrue(review.permissions().containsAll(List.of("TASK.CLAIM", "PRODUCT.APPROVE", "PRODUCT.REJECT")));
    }
}
