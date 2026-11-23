package com.nexus.backend.reputation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.exception.CodedApiException;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

/** Điểm uy tín v0.8 (BR-REP-01..03; AT-43..47). Ghi dữ liệu thật: chỉ chạy trên DB dùng một lần (REPUTATION_TEST_DB_URL). */
@EnabledIfEnvironmentVariable(named = "REPUTATION_TEST_DB_URL", matches = ".+")
@SpringBootTest(properties = "spring.datasource.url=${REPUTATION_TEST_DB_URL}")
class ReputationV08IntegrationTest {

    @Autowired ReputationService reputation;
    @Autowired ReputationAppealService appeals;
    @Autowired ReputationAdminService admin;
    @Autowired JdbcTemplate jdbc;
    @Autowired TransactionTemplate tx;

    private long user(String role) {
        return tx.execute(s -> {
            String name = UUID.randomUUID().toString();
            long id = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail,is_verified) values (?,'x',?,true) returning user_id",
                    Long.class, name, name + "@example.test");
            jdbc.update("insert into identity.role(role_name) values (?) on conflict(role_name) do nothing", role);
            jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name=?", id, role);
            return id;
        });
    }

    private void change(long user, ReputationRole role, int delta) {
        tx.executeWithoutResult(s -> reputation.changeScore(user, role, delta, "test", "AUCTION", "AUC-1", UUID.randomUUID().toString()));
    }

    private BigDecimal score(long user, ReputationRole role) {
        return reputation.score(user, role);
    }

    private boolean locked(long user) {
        return jdbc.queryForObject("select is_locked from identity.users where user_id=?", Boolean.class, user);
    }

    @Test
    void dropBelowTwentyLocksAccountAndNotifiesAdmins() {
        long buyer = user("BUYER");
        long adminUser = user("ADMIN");
        change(buyer, ReputationRole.BUYER, -70); // 30: Hạn chế, chưa khoá
        assertFalse(locked(buyer));
        change(buyer, ReputationRole.BUYER, -15); // 15: Khoá (AT-44)
        assertTrue(locked(buyer));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from ops.staff_notification where user_id=? and kind='ACCOUNT_AUTO_LOCKED'""", Integer.class, adminUser));
    }

    @Test
    void restrictedBuyerCannotBidButNormalAndWarningCan() {
        long buyer = user("BUYER");
        change(buyer, ReputationRole.BUYER, -45); // 55: Cảnh báo, chưa hạn chế
        tx.executeWithoutResult(s -> reputation.requireNotRestricted(buyer, ReputationRole.BUYER, "place new bids"));
        change(buyer, ReputationRole.BUYER, -10); // 45: Hạn chế (AT-43)
        CodedApiException ex = assertThrows(CodedApiException.class,
                () -> tx.executeWithoutResult(s -> reputation.requireNotRestricted(buyer, ReputationRole.BUYER, "place new bids")));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertEquals(ReputationService.RESTRICTED_CODE, ex.getCode());
    }

    @Test
    void adminUnlockRequiresScoreOfAtLeastTwenty() {
        long seller = user("SELLER");
        long adminUser = user("ADMIN");
        change(seller, ReputationRole.SELLER, -90); // 10: khoá
        assertTrue(locked(seller));
        String publicId = PublicId.format(PublicId.USER, seller);
        // AT-45: đặt 10 điểm bị từ chối
        ApiException low = assertThrows(ApiException.class,
                () -> tx.execute(s -> admin.unlock(adminUser, publicId, null, new BigDecimal("10"), "verified")));
        assertEquals(HttpStatus.BAD_REQUEST, low.getStatus());
        assertTrue(locked(seller));
        tx.execute(s -> admin.unlock(adminUser, publicId, null, new BigDecimal("20"), "verified"));
        assertFalse(locked(seller));
        assertEquals(0, score(seller, ReputationRole.SELLER).compareTo(new BigDecimal("20")));
        assertEquals(10, jdbc.queryForObject("""
                select delta from identity.reputation_history where user_id=? and reference_type='ADMIN_ADJUSTMENT'""", Integer.class, seller));
    }

    @Test
    void adminAdjustIsClampedAndAudited() {
        long buyer = user("BUYER");
        long adminUser = user("ADMIN");
        Map<String, Object> view = tx.execute(s -> admin.adjust(adminUser, PublicId.format(PublicId.USER, buyer), null, -30, "manual"));
        assertNotNull(view);
        assertEquals(0, score(buyer, ReputationRole.BUYER).compareTo(new BigDecimal("70")));
        tx.execute(s -> admin.adjust(adminUser, PublicId.format(PublicId.USER, buyer), null, 50, "too much"));
        assertEquals(0, score(buyer, ReputationRole.BUYER).compareTo(new BigDecimal("100"))); // trần 100
        assertEquals(2, jdbc.queryForObject("""
                select count(*) from audit.audit_log where action='REPUTATION_ADJUSTED' and target_id=?""", Integer.class,
                PublicId.format(PublicId.USER, buyer)));
    }

    @Test
    void appealWithinSevenDaysIsProposedBySupportAndApprovedByAdminWithReversalRow() {
        long buyer = user("BUYER");
        long staff = user("STAFF");
        long adminUser = user("ADMIN");
        change(buyer, ReputationRole.BUYER, -20);
        long historyId = jdbc.queryForObject("select history_id from identity.reputation_history where user_id=?", Long.class, buyer);
        Map<String, Object> created = tx.execute(s -> appeals.create(buyer, PublicId.format("REP", historyId), "GHN lost the parcel"));
        String appealId = (String) created.get("appeal_id");
        assertEquals("PENDING_SUPPORT", created.get("status"));
        // Trùng một lần trừ điểm: từ chối
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class,
                () -> tx.execute(s -> appeals.create(buyer, PublicId.format("REP", historyId), "again"))).getStatus());
        // Support chưa nhận task: không đề xuất được
        assertThrows(ApiException.class, () -> tx.execute(s -> appeals.propose(staff, appealId, "ACCEPT", "ok")));
        jdbc.update("""
                update ops.staff_task set status='IN_PROGRESS', assignee_id=?, claimed_at=now()
                where task_type='REPUTATION_APPEAL' and ref_id=? and status='OPEN'""", staff, PublicId.parse(ReputationAppealService.PREFIX, appealId));
        assertEquals("PENDING_ADMIN", tx.execute(s -> appeals.propose(staff, appealId, "ACCEPT", "carrier fault")).get("status"));
        Map<String, Object> decided = tx.execute(s -> appeals.decide(adminUser, appealId, true, "approved"));
        assertEquals("APPROVED", decided.get("status"));
        // Hoàn điểm bằng một dòng đảo, dòng trừ cũ vẫn còn (AT-47)
        assertEquals(0, score(buyer, ReputationRole.BUYER).compareTo(new BigDecimal("100")));
        List<Integer> deltas = jdbc.queryForList("select delta from identity.reputation_history where user_id=? order by history_id", Integer.class, buyer);
        assertEquals(List.of(-20, 20), deltas);
    }

    @Test
    void appealAfterSevenDaysIsRejected() {
        long buyer = user("BUYER");
        // Dòng trừ điểm 8 ngày trước (AT-47: ngày thứ 8 không nhận)
        long historyId = tx.execute(s -> {
            jdbc.update("update identity.reputation_score set score=80 where user_id=? and role='BUYER'", buyer);
            return jdbc.queryForObject("""
                    insert into identity.reputation_history(user_id,role,delta,reason,reference_type,reference_id,event_key,score_before,score_after,created_at)
                    values (?, 'BUYER', -20, 'old', 'AUCTION', 'AUC-1', ?, 100, 80, now() - interval '8 days') returning history_id""",
                    Long.class, buyer, UUID.randomUUID().toString());
        });
        ApiException ex = assertThrows(ApiException.class,
                () -> tx.execute(s -> appeals.create(buyer, PublicId.format("REP", historyId), "late")));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
    }

    @Test
    void completionBonusIsAwardedOncePerOrderAndCappedAtTenPointsPerDay() {
        ReputationBonusJob job = new ReputationBonusJob(jdbc, reputation, tx);
        job.candidates(); // câu chọn đơn chạy được trên schema thật
        long buyer = user("BUYER");
        change(buyer, ReputationRole.BUYER, -30); // 70 để còn chỗ cộng
        org.junit.jupiter.api.Assumptions.assumeTrue(jdbc.queryForObject("select count(*) from commerce.orders", Integer.class) > 0,
                "cần ít nhất 1 đơn mẫu trong DB thử");
        // 6 đơn thử dùng lại người mua/địa chỉ của một đơn có sẵn (chỉ cần khoá ngoại hợp lệ)
        List<Long> orders = new java.util.ArrayList<>();
        for (int i = 0; i < 6; i++) {
            orders.add(jdbc.queryForObject("""
                    insert into commerce.orders(user_id, address_id) select user_id, address_id from commerce.orders
                    order by order_id limit 1 returning order_id""", Long.class));
        }
        int total = 0;
        for (int i = 0; i < 5; i++) {
            long order = orders.get(i);
            Integer points = tx.execute(s -> job.award(new ReputationBonusJob.Candidate(order, buyer, ReputationRole.BUYER)));
            total += points == null ? 0 : points;
        }
        assertEquals(10, total);
        // Đơn thứ 6 trong ngày: đã đủ 10 điểm, để sang ngày sau (không đánh dấu)
        long sixth = orders.get(5);
        Integer sixthPoints = tx.execute(s -> job.award(new ReputationBonusJob.Candidate(sixth, buyer, ReputationRole.BUYER)));
        assertEquals(null, sixthPoints);
        assertEquals(0, jdbc.queryForObject("select count(*) from identity.reputation_award where order_id=? and user_id=?",
                Integer.class, sixth, buyer));
        assertEquals(0, score(buyer, ReputationRole.BUYER).compareTo(new BigDecimal("80")));
        // Cùng một đơn không được cộng lần hai (event key + bảng đánh dấu)
        long first = orders.get(0);
        assertEquals(5, jdbc.queryForObject("select count(*) from identity.reputation_history where user_id=? and reference_type='ORDER'",
                Integer.class, buyer));
        assertEquals(1, jdbc.queryForObject("select count(*) from identity.reputation_award where order_id=? and user_id=?",
                Integer.class, first, buyer));
    }

    @Test
    void completionBonusAtHundredRecordsZeroPoints() {
        ReputationBonusJob job = new ReputationBonusJob(jdbc, reputation, tx);
        long seller = user("SELLER");
        Long order = jdbc.queryForList("select order_id from commerce.orders order by order_id limit 1", Long.class).stream().findFirst().orElse(null);
        org.junit.jupiter.api.Assumptions.assumeTrue(order != null, "cần ít nhất 1 đơn trong DB thử");
        Integer atCap = tx.execute(s -> job.award(new ReputationBonusJob.Candidate(order, seller, ReputationRole.SELLER)));
        assertEquals(Integer.valueOf(0), atCap);
        assertEquals(0, score(seller, ReputationRole.SELLER).compareTo(new BigDecimal("100")));
        assertEquals(0, jdbc.queryForObject("select awarded_points from identity.reputation_award where order_id=? and user_id=?",
                Integer.class, order, seller));
    }
}
