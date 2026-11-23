package com.nexus.backend.task;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * ops.staff_task trên PostgreSQL local (Flyway V25), không Testcontainers.
 * <p>
 * Ca song song (AC-01) cần dữ liệu đã commit nên tạo thật rồi dọn ở {@link #cleanUp()}; dòng audit không xoá được
 * (append-only, V24) nên để lại. Các ca còn lại chạy trong transaction của test và rollback.
 */
@SpringBootTest(properties = "app.task.lease-check-interval-ms=3600000")
class StaffTaskIntegrationTest {

    private static final AtomicLong REF = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1000);

    @Autowired
    private StaffTaskService service;
    @Autowired
    private JdbcTemplate jdbc;

    /** User/task tạo ở ca đã commit, dọn sau test. */
    private final List<Long> committedUsers = new ArrayList<>();
    private final List<Long> committedTasks = new ArrayList<>();

    @AfterEach
    void cleanUp() {
        for (Long userId : committedUsers) {
            // task có sẵn trong DB dev bị claim-next lấy mất thì trả lại OPEN như cũ
            jdbc.update("""
                    update ops.staff_task set status = 'OPEN', assignee_id = null, claimed_at = null, lease_expires_at = null
                    where assignee_id = ? and status = 'IN_PROGRESS'""", userId);
        }
        for (Long taskId : committedTasks) {
            jdbc.update("delete from ops.staff_task where task_id = ?", taskId);
        }
        for (Long userId : committedUsers) {
            jdbc.update("delete from identity.users where user_id = ?", userId);
        }
        committedUsers.clear();
        committedTasks.clear();
    }

    // ------------------------------------------------------------------ helpers

    private long user(String role, String... groups) {
        String name = "zq-task-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject(
                "insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.com");
        jdbc.update("""
                insert into identity.role_user (role_id, user_id)
                select role_id, ? from identity.role where role_name = ?""", id, role);
        for (String group : groups) {
            jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, ?)", id, group);
        }
        return id;
    }

    private long staff(String... groups) {
        return user("STAFF", groups);
    }

    private StaffTask open(String taskType) {
        return service.open(taskType, "PRODUCT", REF.incrementAndGet());
    }

    private StaffTask reload(long taskId) {
        return jdbc.queryForObject("""
                select status, assignee_id, lease_expires_at from ops.staff_task where task_id = ?""",
                (rs, i) -> new StaffTask(taskId, null, null, null, null, rs.getString(1),
                        rs.getObject(2, Long.class), null,
                        rs.getObject(3, java.time.OffsetDateTime.class), null, null, null, null),
                taskId);
    }

    /** Ẩn task OPEN có sẵn của hàng (chỉ trong transaction của test, rollback sau đó). */
    private void hideExistingOpenTasks(String queue) {
        jdbc.update("""
                update ops.staff_task set status = 'CANCELLED', closed_at = now()
                where queue = ? and status = 'OPEN'""", queue);
    }

    private static void assertStatus(HttpStatus expected, ApiException ex) {
        assertEquals(expected, ex.getStatus(), ex.getMessage());
    }

    private static <T> List<Object> runConcurrently(List<Callable<T>> calls) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(calls.size());
        CountDownLatch ready = new CountDownLatch(calls.size());
        CountDownLatch go = new CountDownLatch(1);
        try {
            List<Future<Object>> futures = new ArrayList<>();
            for (Callable<T> call : calls) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    go.await();
                    try {
                        return (Object) call.call();
                    } catch (ApiException ex) {
                        return ex;
                    }
                }));
            }
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            go.countDown();
            List<Object> results = new ArrayList<>();
            for (Future<Object> f : futures) {
                results.add(f.get(30, TimeUnit.SECONDS));
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }

    // ------------------------------------------------------------------ AC-01

    @Test
    @DisplayName("AC-01: 2 thread cùng claim 1 task, chỉ 1 thắng, thread kia 409")
    void concurrentClaimOnlyOneWins() throws Exception {
        long a = staff(TaskTypes.REVIEW);
        long b = staff(TaskTypes.REVIEW);
        committedUsers.addAll(List.of(a, b));
        StaffTask task = open(TaskTypes.PRODUCT_REVIEW);
        committedTasks.add(task.taskId());

        List<Object> results = runConcurrently(List.of(
                () -> service.claim(task.taskId(), a),
                () -> service.claim(task.taskId(), b)));

        long wins = results.stream().filter(StaffTask.class::isInstance).count();
        List<ApiException> losses = results.stream().filter(ApiException.class::isInstance)
                .map(ApiException.class::cast).toList();
        assertEquals(1, wins, results.toString());
        assertEquals(1, losses.size(), results.toString());
        assertStatus(HttpStatus.CONFLICT, losses.get(0));

        StaffTask winner = (StaffTask) results.stream().filter(StaffTask.class::isInstance).findFirst().orElseThrow();
        StaffTask stored = reload(task.taskId());
        assertEquals(StaffTask.IN_PROGRESS, stored.status());
        assertEquals(winner.assigneeId(), stored.assigneeId());
    }

    @Test
    @DisplayName("AC-01: 2 thread claim-next song song nhận 2 task khác nhau (FOR UPDATE SKIP LOCKED)")
    void concurrentClaimNextNeverDuplicates() throws Exception {
        long a = staff(TaskTypes.OPERATIONS);
        long b = staff(TaskTypes.OPERATIONS);
        committedUsers.addAll(List.of(a, b));
        committedTasks.add(open(TaskTypes.INBOUND_RECEIVE).taskId());
        committedTasks.add(open(TaskTypes.OUTBOUND_DISPATCH).taskId());

        List<Object> results = runConcurrently(List.of(
                () -> service.claimNext(TaskTypes.OPERATIONS, a),
                () -> service.claimNext(TaskTypes.OPERATIONS, b)));

        assertTrue(results.stream().allMatch(StaffTask.class::isInstance), results.toString());
        StaffTask first = (StaffTask) results.get(0);
        StaffTask second = (StaffTask) results.get(1);
        assertNotEquals(first.taskId(), second.taskId());
        assertEquals(a, first.assigneeId());
        assertEquals(b, second.assigneeId());
    }

    // ------------------------------------------------------------------ AC-02

    @Test
    @Transactional
    @DisplayName("AC-02: REVIEW hết lease thì người cũ nhận 409, scheduler trả task về OPEN và người khác nhận lại được")
    void reviewLeaseExpiry() {
        long a = staff(TaskTypes.REVIEW);
        long b = staff(TaskTypes.REVIEW);
        StaffTask task = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), a);
        assertNotNull(task.leaseExpiresAt());
        assertEquals(task.taskId(), service.requireLease(task.taskId(), a).taskId()); // còn hạn: qua

        jdbc.update("update ops.staff_task set lease_expires_at = now() - interval '1 minute' where task_id = ?",
                task.taskId());

        ApiException lease = assertThrows(ApiException.class, () -> service.requireLease(task.taskId(), a));
        assertStatus(HttpStatus.CONFLICT, lease);
        assertEquals(StaffTaskService.LEASE_LOST, lease.getMessage());
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.release(task.taskId(), a)));
        assertStatus(HttpStatus.CONFLICT,
                assertThrows(ApiException.class, () -> service.complete(task.taskId(), a, "APPROVED")));

        assertTrue(service.expireLeases() >= 1);
        StaffTask reopened = reload(task.taskId());
        assertEquals(StaffTask.OPEN, reopened.status());
        assertNull(reopened.assigneeId());
        assertNull(reopened.leaseExpiresAt());
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from audit.audit_log
                where action = 'TASK_LEASE_EXPIRED' and target_id = ? and actor_id = ?
                  and after_data ->> 'released_by' = 'SYSTEM'""",
                Long.class, StaffTaskService.publicId(task.taskId()), a));

        // người cũ vẫn bị 409 sau khi task đã về OPEN
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.requireLease(task.taskId(), a)));
        // task xuất hiện lại trong hàng: người khác nhận được
        assertEquals(b, service.claim(task.taskId(), b).assigneeId());
    }

    @Test
    @Transactional
    @DisplayName("AC-02: hàng không có lease giữ task tới khi hoàn tất, scheduler không động tới")
    void queueWithoutLeaseKeepsTask() {
        long ops = staff(TaskTypes.OPERATIONS);
        StaffTask task = service.claim(open(TaskTypes.INBOUND_RECEIVE).taskId(), ops);
        assertNull(task.leaseExpiresAt());
        jdbc.update("update ops.staff_task set claimed_at = now() - interval '30 days' where task_id = ?", task.taskId());

        service.expireLeases();

        StaffTask stored = reload(task.taskId());
        assertEquals(StaffTask.IN_PROGRESS, stored.status());
        assertEquals(ops, stored.assigneeId());
        assertEquals(task.taskId(), service.requireLease(task.taskId(), ops).taskId());

        StaffTask done = service.complete(task.taskId(), ops, "RECEIVED");
        assertEquals(StaffTask.DONE, done.status());
        assertNotNull(done.closedAt());
        assertEquals("RECEIVED", done.result());
    }

    @Test
    @Transactional
    @DisplayName("AC-02: người giữ trả task (release) thì task về OPEN và có audit TASK_RELEASED")
    void releaseReturnsTaskToQueue() {
        long a = staff(TaskTypes.REVIEW);
        StaffTask task = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), a);
        StaffTask released = service.release(task.taskId(), a);
        assertEquals(StaffTask.OPEN, released.status());
        assertNull(released.assigneeId());
        assertNull(released.leaseExpiresAt());
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from audit.audit_log where action = 'TASK_RELEASED' and target_id = ?""",
                Long.class, StaffTaskService.publicId(task.taskId())));
    }

    // ------------------------------------------------------------------ AC-03

    @Test
    @Transactional
    @DisplayName("AC-03: claim task của hàng khác nhóm => 403")
    void claimOtherGroupForbidden() {
        long reviewer = staff(TaskTypes.REVIEW);
        StaffTask auctionTask = open(TaskTypes.AUCTION_REVIEW);
        assertStatus(HttpStatus.FORBIDDEN,
                assertThrows(ApiException.class, () -> service.claim(auctionTask.taskId(), reviewer)));
        assertStatus(HttpStatus.FORBIDDEN,
                assertThrows(ApiException.class, () -> service.claimNext(TaskTypes.AUCTION, reviewer)));
        assertEquals(StaffTask.OPEN, reload(auctionTask.taskId()).status());
    }

    @Test
    @Transactional
    @DisplayName("AC-03: claim-next khi hàng trống => 404; queue sai => 400")
    void claimNextEmptyQueue() {
        long reviewer = staff(TaskTypes.REVIEW);
        hideExistingOpenTasks(TaskTypes.REVIEW);
        ApiException empty = assertThrows(ApiException.class, () -> service.claimNext(TaskTypes.REVIEW, reviewer));
        assertStatus(HttpStatus.NOT_FOUND, empty);
        assertEquals(StaffTaskService.QUEUE_EMPTY, empty.getMessage());
        assertStatus(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () -> service.claimNext("NOPE", reviewer)));
    }

    @Test
    @Transactional
    @DisplayName("AC-03: Admin claim => 403; người không giữ task gọi release => 403; task đã nhận => 409")
    void adminAndNonAssigneeForbidden() {
        long admin = user("ADMIN");
        long a = staff(TaskTypes.REVIEW);
        long b = staff(TaskTypes.REVIEW);
        StaffTask task = open(TaskTypes.PRODUCT_REVIEW);
        assertStatus(HttpStatus.FORBIDDEN, assertThrows(ApiException.class, () -> service.claim(task.taskId(), admin)));
        assertStatus(HttpStatus.FORBIDDEN,
                assertThrows(ApiException.class, () -> service.claimNext(TaskTypes.REVIEW, admin)));

        service.claim(task.taskId(), a);
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.claim(task.taskId(), b)));
        assertStatus(HttpStatus.FORBIDDEN, assertThrows(ApiException.class, () -> service.release(task.taskId(), b)));
        assertStatus(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> service.claim(-1L, a)));
    }

    // ------------------------------------------------------------------ AC-04

    @Test
    @Transactional
    @DisplayName("AC-04: Review Staff đang giữ task vẫn nhận thêm được, không giới hạn số lượng")
    void reviewerHoldsManyTasks() {
        long reviewer = staff(TaskTypes.REVIEW);
        hideExistingOpenTasks(TaskTypes.REVIEW);
        StaffTask t1 = service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), reviewer);
        StaffTask t2 = service.claim(open(TaskTypes.PRODUCT_REVISION_REVIEW).taskId(), reviewer);
        open(TaskTypes.PRODUCT_REVIEW);
        StaffTask t3 = service.claimNext(TaskTypes.REVIEW, reviewer);

        for (StaffTask t : List.of(t1, t2, t3)) {
            assertEquals(StaffTask.IN_PROGRESS, t.status());
            assertEquals(reviewer, t.assigneeId());
            assertNotNull(t.leaseExpiresAt());
        }
        assertEquals(3, jdbc.queryForObject("""
                select count(*) from ops.staff_task where assignee_id = ? and status = 'IN_PROGRESS'""",
                Long.class, reviewer));
    }

    // ------------------------------------------------------------------ AC-05

    @Test
    @Transactional
    @DisplayName("AC-05: task chưa nhận và task ở hàng không có lease không có lease_expires_at; REVIEW = claimed_at + 2h")
    void leaseOnlyForClaimedReviewTasks() {
        StaffTask fresh = open(TaskTypes.PRODUCT_REVIEW);
        assertEquals(StaffTask.OPEN, fresh.status());
        assertNull(fresh.leaseExpiresAt());
        assertNull(fresh.slaDueAt());
        assertNull(fresh.assigneeId());

        long reviewer = staff(TaskTypes.REVIEW);
        StaffTask review = service.claim(fresh.taskId(), reviewer);
        assertEquals(Duration.ofHours(2), Duration.between(review.claimedAt(), review.leaseExpiresAt()));
        assertNull(review.slaDueAt());

        long all = staff(TaskTypes.SUPPORT, TaskTypes.AUCTION, TaskTypes.OPERATIONS, TaskTypes.FINANCE);
        for (String type : List.of(TaskTypes.SUPPORT_REQUEST, TaskTypes.AUCTION_REVIEW, TaskTypes.CONSIGNMENT_REQUEST,
                TaskTypes.INBOUND_RECEIVE, TaskTypes.OUTBOUND_DISPATCH, TaskTypes.PAYOUT_APPROVAL)) {
            StaffTask claimed = service.claim(open(type).taskId(), all);
            assertEquals(StaffTask.IN_PROGRESS, claimed.status(), type);
            assertNotNull(claimed.claimedAt(), type);
            assertNull(claimed.leaseExpiresAt(), type);
            assertNull(reload(claimed.taskId()).leaseExpiresAt(), type);
            // v0.8 BR-TASK-01: nhóm ngoài REVIEW giữ tối đa 5 task (tính chung) nên trả lại sau khi kiểm tra
            service.release(claimed.taskId(), all);
        }
    }

    @Test
    @Transactional
    @DisplayName("open: cùng (task_type, ref_id) đang mở thì không tạo task thứ hai; loại task sai => lỗi")
    void openIsIdempotentAndValidatesType() {
        long ref = REF.incrementAndGet();
        StaffTask first = service.open(TaskTypes.PRODUCT_REVIEW, "PRODUCT", ref);
        StaffTask again = service.open(TaskTypes.PRODUCT_REVIEW, "PRODUCT", ref);
        assertEquals(first.taskId(), again.taskId());
        assertEquals(TaskTypes.REVIEW, first.queue());
        assertThrows(IllegalArgumentException.class, () -> service.open("UNKNOWN_TYPE", "PRODUCT", ref));
    }
}
