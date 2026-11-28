package com.nexus.backend.staffops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.CodedApiException;
import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import com.nexus.backend.task.config.TaskLeaseProperties;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** Hàng đợi task v0.8 (BR-TASK-01, 02, 04; AT-48, AT-49). Chạy trong transaction của test, rollback sau đó. */
@SpringBootTest(properties = "app.task.lease-check-interval-ms=3600000")
@Transactional
class TaskQueueV08IntegrationTest {

    private static final AtomicLong REF = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1000);

    @Autowired StaffTaskService service;
    @Autowired JdbcTemplate jdbc;
    @Autowired OpsJdbc opsJdbc;
    @Autowired OpsTasks opsTasks;
    @Autowired OpsSettings settings;
    @Autowired TransactionTemplate tx;
    @Autowired TaskLeaseProperties taskProperties;

    private long user(String role, String... groups) {
        String name = "zq-v08-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.com");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        for (String g : groups) {
            jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, ?)", id, g);
        }
        return id;
    }

    private StaffTask open(String type) {
        return service.open(type, "TEST_V08", REF.incrementAndGet());
    }

    @Test
    void nonReviewStaffHoldsAtMostFiveTasksButReviewIsUnlimited() {
        long support = user("STAFF", "SUPPORT");
        for (int i = 0; i < 5; i++) {
            service.claim(open(TaskTypes.SUPPORT_REQUEST).taskId(), support);
        }
        // AT-49: task thứ 6 bị chặn
        long sixth = open(TaskTypes.SUPPORT_REQUEST).taskId();
        CodedApiException ex = assertThrows(CodedApiException.class, () -> service.claim(sixth, support));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals(StaffTaskService.TASK_LIMIT_REACHED, ex.getCode());
        assertThrows(CodedApiException.class, () -> service.claimNext("SUPPORT", support));
        // Trả bớt một task thì nhận tiếp được
        long held = jdbc.queryForObject("select task_id from ops.staff_task where assignee_id = ? limit 1", Long.class, support);
        service.release(held, support);
        service.claim(sixth, support);

        // AT-48: REVIEW không giới hạn
        long reviewer = user("STAFF", "REVIEW");
        for (int i = 0; i < 7; i++) {
            service.claim(open(TaskTypes.PRODUCT_REVIEW).taskId(), reviewer);
        }
        assertEquals(7, jdbc.queryForObject("select count(*) from ops.staff_task where assignee_id = ?", Integer.class, reviewer));
    }

    @Test
    void adminReassignRespectsTheLimit() {
        long admin = user("ADMIN");
        long support = user("STAFF", "SUPPORT");
        for (int i = 0; i < 5; i++) {
            service.claim(open(TaskTypes.SUPPORT_REQUEST).taskId(), support);
        }
        long extra = open(TaskTypes.SUPPORT_REQUEST).taskId();
        assertThrows(CodedApiException.class, () -> service.reassign(extra, admin, support, "overflow"));
    }

    @Test
    void claimNextTakesNearestSlaFirstThenOldest() {
        jdbc.update("update ops.staff_task set status = 'CANCELLED', closed_at = now() where queue = 'SUPPORT' and status = 'OPEN'");
        long support = user("STAFF", "SUPPORT");
        long noSla = open(TaskTypes.SUPPORT_REQUEST).taskId();
        long late = open(TaskTypes.SUPPORT_REQUEST).taskId();
        long soon = open(TaskTypes.SUPPORT_REQUEST).taskId();
        jdbc.update("update ops.staff_task set sla_due_at = now() + interval '10 hours' where task_id = ?", late);
        jdbc.update("update ops.staff_task set sla_due_at = now() + interval '1 hour' where task_id = ?", soon);
        assertEquals(soon, service.claimNext("SUPPORT", support).taskId());
        assertEquals(late, service.claimNext("SUPPORT", support).taskId());
        assertEquals(noSla, service.claimNext("SUPPORT", support).taskId());
    }

    @Test
    void colleaguesFilterShowsOthersHeldTasksReadOnly() {
        long me = user("STAFF", "SUPPORT");
        long colleague = user("STAFF", "SUPPORT");
        long theirs = open(TaskTypes.SUPPORT_REQUEST).taskId();
        service.claim(theirs, colleague);
        long mine = open(TaskTypes.SUPPORT_REQUEST).taskId();
        service.claim(mine, me);
        List<Long> colleagues = service.list(me, false, "SUPPORT", null, "COLLEAGUES", 1, 100).items().stream().map(StaffTask::taskId).toList();
        assertTrue(colleagues.contains(theirs));
        assertTrue(!colleagues.contains(mine));
        List<Long> mineScope = service.list(me, false, "SUPPORT", null, "MINE", 1, 100).items().stream().map(StaffTask::taskId).toList();
        assertEquals(List.of(mine), mineScope);
        // Mặc định cũ vẫn không lộ task đồng nghiệp đang giữ
        assertTrue(service.list(me, false, "SUPPORT", null, null, 1, 100).items().stream().noneMatch(t -> t.taskId() == theirs));
        // Chỉ đọc: không thao tác được task người khác giữ
        assertThrows(RuntimeException.class, () -> service.requireLease(theirs, me));
    }

    @Test
    void openTaskPastSlaAlertsAdminsOnceEvenWhenTheWarningWindowWasMissed() {
        // S02 (quyết định 28/11/2026): task chưa ai nhận đã quá hạn thì báo Admin, kể cả khi job đã lỡ khung "sắp quá hạn"
        long admin = user("ADMIN");
        long task = open(TaskTypes.SUPPORT_REQUEST).taskId();
        StaffWorkGenerator generator = new StaffWorkGenerator(opsJdbc, opsTasks, settings, tx, taskProperties);
        String overdue = "select count(*) from ops.staff_notification where user_id = ? and kind = 'TASK_OVERDUE' and source_key like ?";
        jdbc.update("update ops.staff_task set sla_due_at = now() + interval '30 hours' where task_id = ?", task);
        generator.taskAlerts();
        assertEquals(0, jdbc.queryForObject(overdue, Integer.class, admin, "task-overdue:" + task + ":%"), "chưa quá hạn thì không báo");
        jdbc.update("update ops.staff_task set sla_due_at = now() - interval '3 hours' where task_id = ?", task);
        generator.taskAlerts();
        generator.taskAlerts(); // chạy lặp không báo trùng
        assertEquals(1, jdbc.queryForObject(overdue, Integer.class, admin, "task-overdue:" + task + ":%"));
        assertEquals("/admin/tasks?queue=SUPPORT", jdbc.queryForObject(
                "select link from ops.staff_notification where user_id = ? and kind = 'TASK_OVERDUE' and source_key like ?",
                String.class, admin, "task-overdue:" + task + ":%"), "mở thẳng hàng đợi của task");
    }

    @Test
    void idleTaskWithoutActivityFor24HoursAlertsAdminsOnceAndActivityResetsIt() {
        long admin = user("ADMIN");
        long support = user("STAFF", "SUPPORT");
        long task = open(TaskTypes.SUPPORT_REQUEST).taskId();
        service.claim(task, support);
        StaffWorkGenerator generator = new StaffWorkGenerator(opsJdbc, opsTasks, settings, tx, taskProperties);
        generator.taskAlerts();
        String idle = "select count(*) from ops.staff_notification where user_id = ? and kind = 'TASK_IDLE' and source_key like ?";
        assertEquals(0, jdbc.queryForObject(idle, Integer.class, admin, "task-idle:" + task + ":%"));
        jdbc.update("update ops.staff_task set last_activity_at = now() - interval '25 hours' where task_id = ?", task);
        generator.taskAlerts();
        generator.taskAlerts(); // chạy lặp không báo trùng
        assertEquals(1, jdbc.queryForObject(idle, Integer.class, admin, "task-idle:" + task + ":%"));
        // Người giữ thao tác (API nghiệp vụ gọi requireLease) thì đồng hồ 24 giờ tính lại
        service.requireLease(task, support);
        assertTrue(jdbc.queryForObject("select last_activity_at > now() - interval '1 minute' from ops.staff_task where task_id = ?",
                Boolean.class, task));
    }

    @Test
    void newTaskNotifiesGroupMembers() {
        long support = user("STAFF", "SUPPORT");
        long task = open(TaskTypes.SUPPORT_REQUEST).taskId();
        new StaffWorkGenerator(opsJdbc, opsTasks, settings, tx, taskProperties).taskAlerts();
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.staff_notification where user_id = ? and source_key = ?",
                Integer.class, support, "task-new:" + task + ":" + support));
    }
}
