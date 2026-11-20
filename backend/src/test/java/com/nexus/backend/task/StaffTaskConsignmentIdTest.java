package com.nexus.backend.task;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.task.dto.StaffTaskResponse;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.service.StaffTaskService;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * SCRUM-552: claim / claim-next trả consignment_id để FE mở thẳng trang thẩm định.
 * Chạy trên PostgreSQL local trong transaction của test (rollback sau mỗi ca).
 */
@SpringBootTest(properties = "app.task.lease-check-interval-ms=3600000")
@Transactional
class StaffTaskConsignmentIdTest {

    private static final AtomicLong REF = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1000);

    @Autowired
    private StaffTaskService service;
    @Autowired
    private JdbcTemplate jdbc;

    private long staff(String group) {
        String name = "zq-csg-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject(
                "insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.com");
        jdbc.update("""
                insert into identity.role_user (role_id, user_id)
                select role_id, ? from identity.role where role_name = 'STAFF'""", id);
        jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, ?)", id, group);
        return id;
    }

    @Test
    @DisplayName("AC-01: nhận task ký gửi trả consignment_id dạng CSG-xxx theo ref_id")
    void claimConsignmentTaskReturnsConsignmentId() {
        long ref = REF.incrementAndGet();
        StaffTask task = service.open(TaskTypes.CONSIGNMENT_REQUEST, StaffTaskResponse.CONSIGNMENT_REF_TYPE, ref);

        StaffTaskResponse claimed = StaffTaskResponse.of(service.claim(task.taskId(), staff(TaskTypes.AUCTION)));

        assertEquals(String.format("CSG-%03d", ref), claimed.consignmentId());
        assertEquals(ref, claimed.refId());
        assertEquals(StaffTask.IN_PROGRESS, claimed.status());
    }

    @Test
    @DisplayName("AC-01: claim-next của hàng AUCTION cũng trả consignment_id")
    void claimNextConsignmentTaskReturnsConsignmentId() {
        // Chỉ trong transaction của test: ẩn task OPEN có sẵn để claim-next lấy đúng task vừa tạo
        jdbc.update("update ops.staff_task set status = 'CANCELLED', closed_at = now() where queue = 'AUCTION' and status = 'OPEN'");
        long ref = REF.incrementAndGet();
        service.open(TaskTypes.CONSIGNMENT_REQUEST, StaffTaskResponse.CONSIGNMENT_REF_TYPE, ref);

        StaffTaskResponse claimed = StaffTaskResponse.of(service.claimNext(TaskTypes.AUCTION, staff(TaskTypes.AUCTION)));

        assertEquals(String.format("CSG-%03d", ref), claimed.consignmentId());
    }

    @Test
    @DisplayName("AC-02: task không thuộc ký gửi vẫn nhận bình thường, consignment_id = null")
    void claimProductTaskHasNoConsignmentId() {
        StaffTask task = service.open(TaskTypes.PRODUCT_REVIEW, "PRODUCT", REF.incrementAndGet());

        StaffTaskResponse claimed = StaffTaskResponse.of(service.claim(task.taskId(), staff(TaskTypes.REVIEW)));

        assertNull(claimed.consignmentId());
        assertEquals(StaffTask.IN_PROGRESS, claimed.status());
    }

    @Test
    @DisplayName("JSON có khoá consignment_id (null vẫn xuất hiện) và giữ nguyên kiểu ref_id, assignee_id")
    void jsonContract() {
        long ref = REF.incrementAndGet();
        StaffTask task = service.open(TaskTypes.CONSIGNMENT_REQUEST, StaffTaskResponse.CONSIGNMENT_REF_TYPE, ref);
        long staffId = staff(TaskTypes.AUCTION);
        String body = JsonMapper.builder().build().writeValueAsString(StaffTaskResponse.of(service.claim(task.taskId(), staffId)));

        assertTrue(body.contains("\"consignment_id\":\"CSG-"), body);
        assertTrue(body.contains("\"ref_id\":" + ref), body);
        assertTrue(body.contains(String.format("\"assignee_id\":\"USR-%03d\"", staffId)), body);

        StaffTask product = service.open(TaskTypes.PRODUCT_REVIEW, "PRODUCT", REF.incrementAndGet());
        String productBody = JsonMapper.builder().build().writeValueAsString(StaffTaskResponse.of(product));
        assertTrue(productBody.contains("\"consignment_id\":null"), productBody);
    }
}
