package com.nexus.backend.task;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.staffgroup.service.StaffGroupService;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.repository.StaffTaskRepository;
import com.nexus.backend.task.service.StaffTaskService;
import java.time.Duration;
import java.util.List;
import java.util.Set;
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
 * AC-06 đến AC-10 của S-03 trên PostgreSQL local. Mọi ca chạy trong transaction của test và rollback.
 * DB dev có thể có sẵn task: kiểm tra theo id task do test tạo, hoặc ẩn task OPEN có sẵn trước (rollback sau đó).
 */
@SpringBootTest(properties = "app.task.lease-check-interval-ms=3600000")
@Transactional
class StaffTaskQueueAdminIntegrationTest {

    private static final AtomicLong REF = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1000 + 500);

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
        String name = "zq-taskq-" + UUID.randomUUID().toString().substring(0, 12);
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

    private StaffTask open(String type) {
        return service.open(type, "PRODUCT", REF.incrementAndGet());
    }

    private StaffTask stored(long taskId) {
        return jdbc.queryForObject("select status, assignee_id, lease_expires_at from ops.staff_task where task_id = ?",
                (rs, i) -> new StaffTask(taskId, null, null, null, null, rs.getString(1), rs.getObject(2, Long.class),
                        null, rs.getObject(3, java.time.OffsetDateTime.class), null, null, null, null), taskId);
    }

    private Set<Long> visibleIds(long viewer, boolean all, String queue) {
        Set<Long> ids = new java.util.HashSet<>();
        for (int page = 1; ; page++) {
            var result = service.list(viewer, all, queue, null, page, 100);
            result.items().forEach(task -> ids.add(task.taskId()));
            if ((long) page * result.size() >= result.total()) return ids;
        }
    }

    private void hideExistingOpen() {
        jdbc.update("update ops.staff_task set status = 'CANCELLED', closed_at = now() where status = 'OPEN'");
    }

    private long auditCount(String action, long taskId) {
        return jdbc.queryForObject("select count(*) from audit.audit_log where action = ? and target_id = ?",
                Long.class, action, StaffTaskService.publicId(taskId));
    }

    private static void assertStatus(HttpStatus expected, ApiException ex) {
        assertEquals(expected, ex.getStatus(), ex.getMessage());
    }

    // ------------------------------------------------------------------ AC-06

    @Test
    @DisplayName("AC-06: Staff thấy task OPEN của nhóm mình và task của mình, không thấy task người khác giữ; Admin thấy tất cả")
    void visibilityByScope() {
        long a = staff(TaskTypes.REVIEW);
        long b = staff(TaskTypes.REVIEW);
        long admin = user("ADMIN");
        StaffTask openReview = open(TaskTypes.PRODUCT_REVIEW);
        StaffTask heldByA = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), a);
        StaffTask heldByB = service.claim(open(TaskTypes.PRODUCT_REVISION_REVIEW).taskId(), b);
        StaffTask openAuction = open(TaskTypes.AUCTION_REVIEW);

        Set<Long> seenByA = visibleIds(a, false, null);
        assertTrue(seenByA.contains(openReview.taskId()));
        assertTrue(seenByA.contains(heldByA.taskId()));
        assertFalse(seenByA.contains(heldByB.taskId()), "không thấy task người khác đang giữ");
        assertFalse(seenByA.contains(openAuction.taskId()), "không thấy hàng khác nhóm");

        Set<Long> seenByAdmin = visibleIds(admin, true, null);
        assertTrue(seenByAdmin.containsAll(List.of(openReview.taskId(), heldByA.taskId(), heldByB.taskId(),
                openAuction.taskId())));

        List<StaffTask> mine = service.mine(a, 1, 100).items();
        assertEquals(List.of(heldByA.taskId()), mine.stream().map(StaffTask::taskId).toList());

        // Staff REVIEW lọc ?queue=AUCTION (hàng của nhóm khác) => 403 (SCRUM-520)
        ApiException otherQueue = assertThrows(ApiException.class,
                () -> service.list(a, false, TaskTypes.AUCTION, null, 1, 20));
        assertStatus(HttpStatus.FORBIDDEN, otherQueue);
        // hàng của nhóm mình => 200; Admin (phạm vi ALL) lọc hàng bất kỳ => 200
        Set<Long> ownQueue = visibleIds(a, false, TaskTypes.REVIEW);
        assertTrue(ownQueue.containsAll(List.of(openReview.taskId(), heldByA.taskId())));
        assertFalse(ownQueue.contains(heldByB.taskId()));
        assertTrue(visibleIds(admin, true, TaskTypes.AUCTION).contains(openAuction.taskId()));
        assertStatus(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () -> service.list(a, false, "X", null, 1, 20)));
        assertStatus(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () -> service.list(a, false, null, "X", 1, 20)));
        assertStatus(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () -> service.list(a, false, null, null, 0, 20)));
        assertStatus(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () -> service.list(a, false, null, null, 1, 101)));
    }

    @Test
    @DisplayName("AC-06: summary chỉ gồm hàng của nhóm mình, đếm OPEN / IN_PROGRESS / của mình")
    void summaryCounts() {
        hideExistingOpen();
        long a = staff(TaskTypes.REVIEW, TaskTypes.FINANCE);
        long admin = user("ADMIN");
        open(TaskTypes.PRODUCT_REVIEW);
        service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), a);

        List<StaffTaskRepository.QueueCount> summary = service.summary(a, false);
        assertEquals(List.of(TaskTypes.REVIEW, TaskTypes.FINANCE),
                summary.stream().map(StaffTaskRepository.QueueCount::queue).toList());
        StaffTaskRepository.QueueCount review = summary.get(0);
        assertEquals(1, review.open());
        assertTrue(review.inProgress() >= 1);
        assertEquals(1, review.mine());
        assertEquals(0, summary.get(1).open());

        assertEquals(TaskTypes.QUEUES, service.summary(admin, true).stream()
                .map(StaffTaskRepository.QueueCount::queue).toList());
    }

    @Test
    @DisplayName("Task bị giữ quá lâu: đếm và lọc trong DB trên toàn hàng, không giới hạn trang đầu")
    void staleTasksAreCountedAndListedAcrossAllPages() {
        long f = staff(TaskTypes.FINANCE);
        long admin = user("ADMIN");
        long idle = service.claim(open(TaskTypes.PAYOUT_APPROVAL).taskId(), f).taskId();
        long fresh = service.claim(open(TaskTypes.PAYOUT_APPROVAL).taskId(), f).taskId();
        jdbc.update("update ops.staff_task set last_activity_at = now() - interval '25 hours' where task_id = ?", idle);

        long before = service.summary(admin, true).stream().filter(c -> c.queue().equals(TaskTypes.FINANCE))
                .findFirst().orElseThrow().stale();
        assertTrue(before >= 1);

        Set<Long> stale = new java.util.HashSet<>();
        for (int page = 1; ; page++) {
            var result = service.list(admin, true, TaskTypes.FINANCE, null, "STALE", page, 100);
            result.items().forEach(t -> stale.add(t.taskId()));
            if ((long) page * result.size() >= result.total()) break;
        }
        assertTrue(stale.contains(idle));
        assertFalse(stale.contains(fresh));
        assertEquals(before, stale.size());
    }

    // ------------------------------------------------------------------ AC-07

    @Test
    @DisplayName("AC-07: danh sách và claim-next theo FIFO (cũ nhất trước); sla_due_at để trống")
    void fifoOrder() {
        hideExistingOpen();
        long a = staff(TaskTypes.OPERATIONS);
        StaffTask newest = open(TaskTypes.INBOUND_RECEIVE);
        StaffTask oldest = open(TaskTypes.OUTBOUND_DISPATCH);
        StaffTask middle = open(TaskTypes.INBOUND_RECEIVE);
        jdbc.update("update ops.staff_task set created_at = now() - interval '1 hour' where task_id = ?", newest.taskId());
        jdbc.update("update ops.staff_task set created_at = now() - interval '3 hours' where task_id = ?", oldest.taskId());
        jdbc.update("update ops.staff_task set created_at = now() - interval '2 hours' where task_id = ?", middle.taskId());

        List<Long> listed = service.list(a, false, TaskTypes.OPERATIONS, StaffTask.OPEN, 1, 20).items().stream()
                .map(StaffTask::taskId).toList();
        assertEquals(List.of(oldest.taskId(), middle.taskId(), newest.taskId()), listed);

        StaffTask first = service.claimNext(TaskTypes.OPERATIONS, a);
        assertEquals(oldest.taskId(), first.taskId());
        assertNull(first.slaDueAt());
        assertEquals(middle.taskId(), service.claimNext(TaskTypes.OPERATIONS, a).taskId());
    }

    // ------------------------------------------------------------------ AC-08

    @Test
    @DisplayName("AC-08: Admin đổi nhóm thì task ở hàng bị gỡ về OPEN ngay, có audit; token cũ thao tác nhận 409")
    void groupChangeReleasesTasks() {
        long admin = user("ADMIN");
        long s = staff(TaskTypes.REVIEW, TaskTypes.AUCTION);
        StaffTask review = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), s);
        StaffTask auction = service.claim(open(TaskTypes.AUCTION_REVIEW).taskId(), s);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(new AuthenticatedUser(admin), null, List.of()));

        var response = staffGroupService.setGroups(admin, s, List.of(TaskTypes.AUCTION));

        assertEquals(1, response.releasedTasks());
        StaffTask r = stored(review.taskId());
        assertEquals(StaffTask.OPEN, r.status());
        assertNull(r.assigneeId());
        assertNull(r.leaseExpiresAt());
        assertEquals(StaffTask.IN_PROGRESS, stored(auction.taskId()).status());
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from audit.audit_log
                where action = 'TASK_RELEASED' and target_id = ? and actor_id = ? and reason like '%REVIEW%'""",
                Long.class, StaffTaskService.publicId(review.taskId()), admin));

        // token cũ vẫn ghi nhóm REVIEW, nhưng task đã bị thu hồi
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.requireLease(review.taskId(), s)));
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.release(review.taskId(), s)));
        // và không nhận lại được nữa vì nhóm đọc từ DB
        assertStatus(HttpStatus.FORBIDDEN, assertThrows(ApiException.class, () -> service.claim(review.taskId(), s)));
    }

    @Test
    @DisplayName("AC-08: khoá Staff (releaseByAssignee với keepQueues rỗng) thu hồi mọi task, có audit")
    void lockReleasesAllTasks() {
        long s = staff(TaskTypes.SUPPORT, TaskTypes.OPERATIONS);
        StaffTask t1 = service.claim(open(TaskTypes.SUPPORT_REQUEST).taskId(), s);
        StaffTask t2 = service.claim(open(TaskTypes.INBOUND_RECEIVE).taskId(), s);

        assertEquals(2, service.releaseByAssignee(s, List.of()));

        for (StaffTask t : List.of(t1, t2)) {
            assertEquals(StaffTask.OPEN, stored(t.taskId()).status());
            assertEquals(1, auditCount("TASK_RELEASED", t.taskId()));
            assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.requireLease(t.taskId(), s)));
        }
    }

    // ------------------------------------------------------------------ AC-09

    @Test
    @DisplayName("AC-09: Admin thu hồi task (bắt buộc lý do), người giữ cũ nhận 409")
    void adminRevoke() {
        long admin = user("ADMIN");
        long s = staff(TaskTypes.REVIEW);
        StaffTask task = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), s);

        assertStatus(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () -> service.revoke(task.taskId(), admin, " ")));
        StaffTask revoked = service.revoke(task.taskId(), admin, "Staff nghỉ phép");
        assertEquals(StaffTask.OPEN, revoked.status());
        assertNull(revoked.assigneeId());
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from audit.audit_log
                where action = 'TASK_RELEASED' and target_id = ? and actor_id = ? and reason = 'Staff nghỉ phép'""",
                Long.class, StaffTaskService.publicId(task.taskId()), admin));
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.requireLease(task.taskId(), s)));
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.revoke(task.taskId(), admin, "lại")));
        assertStatus(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> service.revoke(-1L, admin, "x")));
    }

    @Test
    @DisplayName("AC-09: Admin giao lại task cho Staff khác cùng nhóm; sai nhóm hoặc Admin => 422; Admin claim => 403")
    void adminReassign() {
        long admin = user("ADMIN");
        long a = staff(TaskTypes.REVIEW);
        long b = staff(TaskTypes.REVIEW);
        long outsider = staff(TaskTypes.FINANCE);
        StaffTask task = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), a);

        assertStatus(HttpStatus.FORBIDDEN, assertThrows(ApiException.class, () -> service.claim(task.taskId(), admin)));
        assertStatus(HttpStatus.UNPROCESSABLE_CONTENT,
                assertThrows(ApiException.class, () -> service.reassign(task.taskId(), admin, outsider, null)));
        assertStatus(HttpStatus.UNPROCESSABLE_CONTENT,
                assertThrows(ApiException.class, () -> service.reassign(task.taskId(), admin, admin, null)));

        StaffTask moved = service.reassign(task.taskId(), admin, b, "Cân bằng tải");
        assertEquals(b, moved.assigneeId());
        assertEquals(StaffTask.IN_PROGRESS, moved.status());
        assertNotNull(moved.leaseExpiresAt());
        assertEquals(Duration.ofHours(2), Duration.between(moved.claimedAt(), moved.leaseExpiresAt()));
        assertEquals(1, auditCount("TASK_REASSIGNED", task.taskId()));

        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.requireLease(task.taskId(), a)));
        assertEquals(task.taskId(), service.requireLease(task.taskId(), b).taskId());

        // task OPEN cũng giao được; task đã đóng => 409
        StaffTask openTask = open(TaskTypes.PRODUCT_REVIEW);
        assertEquals(a, service.reassign(openTask.taskId(), admin, a, null).assigneeId());
        service.complete(openTask.taskId(), a, "APPROVED");
        assertStatus(HttpStatus.CONFLICT,
                assertThrows(ApiException.class, () -> service.reassign(openTask.taskId(), admin, b, null)));
    }

    // ------------------------------------------------------------------ AC-10

    @Test
    @DisplayName("AC-10: cả 5 hàng: Staff đúng nhóm thấy và nhận được task, nhóm khác không thấy và bị 403")
    void allFiveQueues() {
        hideExistingOpen();
        List<List<String>> cases = List.of(
                List.of(TaskTypes.SUPPORT, TaskTypes.SUPPORT_REQUEST),
                List.of(TaskTypes.REVIEW, TaskTypes.PRODUCT_REVIEW),
                List.of(TaskTypes.AUCTION, TaskTypes.CONSIGNMENT_REQUEST),
                List.of(TaskTypes.OPERATIONS, TaskTypes.OUTBOUND_DISPATCH),
                List.of(TaskTypes.FINANCE, TaskTypes.PAYOUT_APPROVAL));
        for (List<String> c : cases) {
            String queue = c.get(0);
            String type = c.get(1);
            long member = staff(queue);
            String otherQueue = queue.equals(TaskTypes.SUPPORT) ? TaskTypes.FINANCE : TaskTypes.SUPPORT;
            long outsider = staff(otherQueue);
            StaffTask t1 = open(type);
            StaffTask t2 = open(type);

            assertTrue(visibleIds(member, false, queue).containsAll(List.of(t1.taskId(), t2.taskId())), queue);
            assertFalse(visibleIds(outsider, false, null).contains(t1.taskId()), queue);
            assertStatus(HttpStatus.FORBIDDEN, assertThrows(ApiException.class, () -> service.claim(t1.taskId(), outsider)));
            assertStatus(HttpStatus.FORBIDDEN, assertThrows(ApiException.class, () -> service.claimNext(queue, outsider)));

            assertEquals(member, service.claim(t1.taskId(), member).assigneeId(), queue);
            assertEquals(t2.taskId(), service.claimNext(queue, member).taskId(), queue);
            assertEquals(2, service.mine(member, 1, 20).total(), queue);
        }
    }
}
