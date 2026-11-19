package com.nexus.backend.task;

import static org.junit.jupiter.api.Assertions.*;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.util.UUID;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

/** Commits fixtures to test real transaction boundaries. Use a disposable database only. */
@EnabledIfEnvironmentVariable(named = "STAFF_TASK_TEST_DB_URL", matches = ".+")
@SpringBootTest(properties = {"spring.datasource.url=${STAFF_TASK_TEST_DB_URL}",
        "app.task.lease-check-interval-ms=3600000"})
class StaffTaskConcurrencyRegressionTest {
    @Autowired StaffTaskService tasks;
    @Autowired JdbcTemplate jdbc;
    @Autowired TransactionTemplate tx;
    private final List<Long> fixtureTasks = new ArrayList<>();

    @AfterEach
    void removeTasks() {
        for (Long id : fixtureTasks) jdbc.update("delete from ops.staff_task where task_id=?", id);
    }

    private long staff() {
        String name = "race-" + UUID.randomUUID();
        long id = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name='STAFF'", id);
        jdbc.update("insert into identity.staff_group_member(user_id,group_code) values (?,'REVIEW')", id);
        return id;
    }

    private StaffTask open() {
        StaffTask task = tasks.open(TaskTypes.PRODUCT_REVIEW, "PRODUCT", Math.abs(UUID.randomUUID().getMostSignificantBits()));
        fixtureTasks.add(task.taskId());
        return task;
    }

    @Test
    void listingReopensMoreThanOneSchedulerBatch() {
        long owner = staff();
        long viewer = staff();
        tx.executeWithoutResult(s -> {
            for (int i = 0; i < 101; i++) tasks.claim(open().taskId(), owner);
            jdbc.update("update ops.staff_task set lease_expires_at=now()-interval '1 minute' where assignee_id=?", owner);
        });
        tasks.list(viewer, false, "REVIEW", "OPEN", 1, 100);
        assertEquals(0, jdbc.queryForObject("select count(*) from ops.staff_task where assignee_id=? and status='IN_PROGRESS'",
                Integer.class, owner));
    }

    @Test
    void expiredReleaseReopensEvenThoughTheRequestRollsBack() {
        long owner = staff();
        long taskId = tasks.claim(open().taskId(), owner).taskId();
        jdbc.update("update ops.staff_task set lease_expires_at=now()-interval '1 minute' where task_id=?", taskId);
        ApiException error = assertThrows(ApiException.class, () -> tasks.release(taskId, owner));
        assertEquals(HttpStatus.CONFLICT, error.getStatus());
        assertEquals("OPEN", jdbc.queryForObject("select status from ops.staff_task where task_id=?", String.class, taskId));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit.audit_log where action='TASK_LEASE_EXPIRED' and target_id=?",
                Integer.class, StaffTaskService.publicId(taskId)));
    }

    @Test
    void claimWaitsForConcurrentAccountLockAndRejectsTheOldToken() throws Exception {
        long owner = staff();
        long taskId = open().taskId();
        CountDownLatch locked = new CountDownLatch(1);
        CountDownLatch commit = new CountDownLatch(1);
        try (ExecutorService workers = Executors.newFixedThreadPool(2)) {
            Future<?> lock = workers.submit(() -> tx.executeWithoutResult(s -> {
                jdbc.update("update identity.users set is_locked=true where user_id=?", owner);
                locked.countDown();
                try {
                    assertTrue(commit.await(5, TimeUnit.SECONDS));
                } catch (InterruptedException e) { throw new RuntimeException(e); }
            }));
            assertTrue(locked.await(5, TimeUnit.SECONDS));
            Future<?> claim = workers.submit(() -> tasks.claim(taskId, owner));
            try {
                assertThrows(TimeoutException.class, () -> claim.get(300, TimeUnit.MILLISECONDS),
                        "claim must serialize with Admin locking the staff account");
            } finally {
                commit.countDown();
            }
            lock.get(5, TimeUnit.SECONDS);
            ExecutionException rejected = assertThrows(ExecutionException.class, () -> claim.get(5, TimeUnit.SECONDS));
            assertInstanceOf(ApiException.class, rejected.getCause());
            assertEquals(HttpStatus.FORBIDDEN, ((ApiException) rejected.getCause()).getStatus());
            assertEquals("OPEN", jdbc.queryForObject("select status from ops.staff_task where task_id=?", String.class, taskId));
        } finally { commit.countDown(); }
    }
}
