package com.nexus.backend.audit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.audit.dto.AuditLogListResponse;
import com.nexus.backend.audit.dto.AuditLogResponse;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.auction.service.SellerAuctionService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.util.PublicId;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * audit.audit_log trên PostgreSQL local (Flyway V24). Trigger chặn DELETE nên không dọn bằng DELETE được:
 * mọi dữ liệu tạo trong transaction của test rồi rollback. Postgres huỷ cả transaction sau lỗi đầu tiên,
 * nên mỗi lệnh bị DB từ chối nằm ở một test riêng.
 */
@SpringBootTest
@Transactional
class AuditLogIntegrationTest {

    private static final String TYPE = "ZQTEST";

    @Autowired
    private AuditService auditService;
    @Autowired
    private SellerAuctionService sellerAuctionService;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private EntityManager entityManager;
    @Autowired
    private TransactionTemplate tx;

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private static String uniqueTarget() {
        return "zq-" + UUID.randomUUID();
    }

    private long insertOne(String targetId) {
        auditService.record(1L, AuditAction.TASK_CLAIMED, TYPE, targetId, null, null, null, null);
        return jdbc.queryForObject("select audit_id from audit.audit_log where target_id = ?", Long.class, targetId);
    }

    private long countByTarget(String targetId) {
        return jdbc.queryForObject("select count(*) from audit.audit_log where target_id = ?", Long.class, targetId);
    }

    private long user(String name) {
        return jdbc.queryForObject(
                "insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.com");
    }

    // ------------------------------------------------------------------ AC-01

    @Test
    @DisplayName("AC-01: UPDATE trực tiếp trong DB bị trigger từ chối")
    void updateIsRejected() {
        long id = insertOne(uniqueTarget());
        DataAccessException ex = assertThrows(DataAccessException.class,
                () -> jdbc.update("update audit.audit_log set reason = 'sửa' where audit_id = ?", id));
        assertTrue(ex.getMostSpecificCause().getMessage().contains("append-only"), ex.getMessage());
    }

    @Test
    @DisplayName("AC-01: DELETE trực tiếp trong DB bị trigger từ chối")
    void deleteIsRejected() {
        long id = insertOne(uniqueTarget());
        DataAccessException ex = assertThrows(DataAccessException.class,
                () -> jdbc.update("delete from audit.audit_log where audit_id = ?", id));
        assertTrue(ex.getMostSpecificCause().getMessage().contains("append-only"), ex.getMessage());
    }

    @Test
    @DisplayName("AC-01: TRUNCATE bị trigger từ chối")
    void truncateIsRejected() {
        DataAccessException ex = assertThrows(DataAccessException.class, () -> jdbc.execute("truncate audit.audit_log"));
        assertTrue(ex.getMostSpecificCause().getMessage().contains("append-only"), ex.getMessage());
    }

    // ------------------------------------------------------------------ AC-03

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("AC-03: gọi record ngoài transaction báo lỗi và không ghi gì")
    void recordRequiresTransaction() {
        String target = uniqueTarget();
        assertThrows(IllegalTransactionStateException.class,
                () -> auditService.record(1L, AuditAction.TASK_CLAIMED, TYPE, target, null, null, null, null));
        assertEquals(0, countByTarget(target));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("AC-03: nghiệp vụ lỗi làm rollback thì dòng audit cũng rollback")
    void auditRollsBackWithBusiness() {
        String target = uniqueTarget();
        assertThrows(IllegalStateException.class, () -> tx.executeWithoutResult(status -> {
            auditService.record(1L, AuditAction.TASK_CLAIMED, TYPE, target, null, null, null, null);
            assertEquals(1, countByTarget(target)); // đã INSERT, cùng transaction
            throw new IllegalStateException("nghiệp vụ thất bại sau khi ghi audit");
        }));
        assertEquals(0, countByTarget(target));
    }

    // ------------------------------------------------------------------ AC-04 và trường bắt buộc

    @Test
    @DisplayName("AC-04: PRODUCT_REJECTED và AUCTION_CANCELLED thiếu reason => 400")
    void reasonRequiredForRejectAndCancel() {
        for (String action : List.of(AuditAction.PRODUCT_REJECTED, AuditAction.AUCTION_CANCELLED)) {
            for (String reason : new String[] {null, "  "}) {
                ApiException ex = assertThrows(ApiException.class,
                        () -> auditService.record(1L, action, TYPE, uniqueTarget(), reason, null, null, null));
                assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
            }
        }
    }

    @Test
    @DisplayName("AC-04: DB cũng chặn dòng PRODUCT_REJECTED không có reason (ghi thẳng bằng SQL)")
    void reasonRequiredInDatabase() {
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update(
                "insert into audit.audit_log (actor_id, action, target_type, target_id) values (1, 'PRODUCT_REJECTED', ?, ?)",
                TYPE, uniqueTarget()));
    }

    @Test
    @DisplayName("actor_id, action, target_type, target_id bắt buộc")
    void requiredFields() {
        assertThrows(IllegalArgumentException.class,
                () -> auditService.record(null, AuditAction.TASK_CLAIMED, TYPE, "x", null, null, null, null));
        assertThrows(IllegalArgumentException.class,
                () -> auditService.record(1L, " ", TYPE, "x", null, null, null, null));
        assertThrows(IllegalArgumentException.class,
                () -> auditService.record(1L, AuditAction.TASK_CLAIMED, null, "x", null, null, null, null));
        assertThrows(IllegalArgumentException.class,
                () -> auditService.record(1L, AuditAction.TASK_CLAIMED, TYPE, "", null, null, null, null));
    }

    // ------------------------------------------------------------------ AC-02

    @Test
    @DisplayName("AC-02: lọc theo target_type, target_id, actor_id; mới nhất trước; JSON và tên actor trả đúng")
    void listFilters() {
        long alice = user("zqaudit_" + UUID.randomUUID().toString().substring(0, 8));
        long bob = user("zqaudit_" + UUID.randomUUID().toString().substring(0, 8));
        String t1 = uniqueTarget();
        String t2 = uniqueTarget();
        auditService.record(alice, AuditAction.PRODUCT_APPROVED, TYPE, t1, null, null,
                Map.of("review_status", "PENDING_REVIEW"), Map.of("review_status", "APPROVED"));
        auditService.record(bob, AuditAction.PRODUCT_REJECTED, TYPE, t1, "Ảnh mờ", List.of("https://e.x/1.jpg"), null, null);
        auditService.record(alice, AuditAction.TASK_CLAIMED, TYPE, t2, null, null, null, null);

        AuditLogListResponse byTarget = auditService.list("zqtest", t1, null, 1, 20);
        assertEquals(2, byTarget.pagination().totalItems());
        AuditLogResponse newest = byTarget.data().get(0);
        assertEquals(AuditAction.PRODUCT_REJECTED, newest.action());
        assertEquals("Ảnh mờ", newest.reason());
        assertEquals("https://e.x/1.jpg", newest.evidence().get(0).asString());
        assertEquals(PublicId.format(PublicId.USER, bob), newest.actor().userId());
        AuditLogResponse oldest = byTarget.data().get(1);
        assertEquals("APPROVED", oldest.afterData().get("review_status").asString());
        assertNull(oldest.evidence());
        assertTrue(oldest.auditId().startsWith("AUD-"));

        AuditLogListResponse byActor = auditService.list(TYPE, null, PublicId.format(PublicId.USER, alice), 1, 20);
        assertEquals(2, byActor.pagination().totalItems());
        assertTrue(byActor.data().stream().allMatch(r -> r.actor().userId().equals(PublicId.format(PublicId.USER, alice))));
        assertTrue(byActor.data().get(0).actor().userName().startsWith("zqaudit_"));

        AuditLogListResponse both = auditService.list(TYPE, t1, String.valueOf(alice), 1, 20);
        assertEquals(1, both.pagination().totalItems());
        assertEquals(AuditAction.PRODUCT_APPROVED, both.data().get(0).action());

        AuditLogListResponse page2 = auditService.list(TYPE, t1, null, 2, 1);
        assertEquals(1, page2.data().size());
        assertEquals(2, page2.pagination().totalPages());
        assertEquals(AuditAction.PRODUCT_APPROVED, page2.data().get(0).action());
    }

    @Test
    @DisplayName("AC-02: target_id dạng PRD-7 khớp giá trị đã lưu PRD-007")
    void targetIdIsNormalized() {
        long productId = 900_000_000L + (System.nanoTime() % 1_000_000L);
        String stored = PublicId.format(PublicId.PRODUCT, productId);
        auditService.record(1L, AuditAction.PRODUCT_APPROVED, "PRODUCT", stored, null, null, null, null);
        AuditLogListResponse res = auditService.list("PRODUCT", "prd-" + productId, null, null, null);
        assertEquals(1, res.pagination().totalItems());
        assertEquals(stored, res.data().get(0).targetId());
    }

    @Test
    @DisplayName("AC-02: filter hoặc phân trang sai => 400")
    void invalidFilters() {
        for (Runnable call : List.<Runnable>of(
                () -> auditService.list("bad type!", null, null, 1, 20),
                () -> auditService.list(null, null, "abc", 1, 20),
                () -> auditService.list(null, null, null, 0, 20),
                () -> auditService.list(null, null, null, 1, 101))) {
            ApiException ex = assertThrows(ApiException.class, call::run);
            assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        }
    }

    // ------------------------------------------------------------------ AC-05 (chạy thật trên DB)

    @Test
    @DisplayName("AC-05: huỷ phiên lưu reason, evidence (JSONB) vào auction và ghi đúng 1 dòng audit AUCTION_CANCELLED")
    void cancelAuctionPersistsAndAudits() {
        long seller = user("zqaudit_" + UUID.randomUUID().toString().substring(0, 8));
        long category = jdbc.queryForObject(
                "insert into catalog.category (category_name) values ('ZQAudit cat') returning category_id", Long.class);
        long warehouse = jdbc.queryForObject(
                "insert into catalog.warehouse (warehouse_name, warehouse_address) values ('zq', 'zq') returning warehouse_id", Long.class);
        long product = jdbc.queryForObject(
                "insert into catalog.product (category_id, product_name, price) values (?, 'ZQAudit product', 1000) returning product_id",
                Long.class, category);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)",
                seller, warehouse, product);
        long auction = jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, status)
                values (?, now() + interval '1 day', now() + interval '2 day', 10, 100, 'SCHEDULED') returning auction_id
                """, Long.class, product);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(seller), null, List.of(new SimpleGrantedAuthority("ROLE_SELLER"))));

        sellerAuctionService.cancelAuction(seller, auction, "Sản phẩm hư hỏng", List.of("https://e.x/proof.jpg"));
        entityManager.flush();

        Map<String, Object> row = jdbc.queryForMap(
                "select status, cancel_reason, cancel_evidence::text as ev, cancelled_by, cancelled_at from auction.auction where auction_id = ?",
                auction);
        assertEquals("CANCELLED", row.get("status"));
        assertEquals("Sản phẩm hư hỏng", row.get("cancel_reason"));
        assertEquals("[\"https://e.x/proof.jpg\"]", row.get("ev"));
        assertEquals(seller, ((Number) row.get("cancelled_by")).longValue());
        assertTrue(row.get("cancelled_at") != null);

        String target = PublicId.format(PublicId.AUCTION, auction);
        List<Map<String, Object>> audits = jdbc.queryForList("""
                select actor_id, reason, evidence::text as ev, before_data->>'status' as before_status, after_data->>'status' as after_status
                from audit.audit_log where action = 'AUCTION_CANCELLED' and target_type = 'AUCTION' and target_id = ?
                """, target);
        assertEquals(1, audits.size());
        Map<String, Object> audit = audits.get(0);
        assertEquals(seller, ((Number) audit.get("actor_id")).longValue());
        assertEquals("Sản phẩm hư hỏng", audit.get("reason"));
        assertEquals("[\"https://e.x/proof.jpg\"]", audit.get("ev"));
        assertEquals("SCHEDULED", audit.get("before_status"));
        assertEquals("CANCELLED", audit.get("after_status"));
    }
}
