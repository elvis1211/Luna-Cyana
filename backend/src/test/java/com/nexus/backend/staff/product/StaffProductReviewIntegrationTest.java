package com.nexus.backend.staff.product;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staff.product.service.StaffProductReviewService;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@EnabledIfEnvironmentVariable(named = "NEXUS_PRODUCT_REVIEW_IT", matches = "true")
class StaffProductReviewIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired StaffProductReviewService service;
    @Autowired JwtService jwt;
    @Autowired MockMvc mvc;
    @Autowired EntityManager entityManager;

    long reviewer;
    long seller;
    long product;
    String productId;

    @BeforeEach
    void setup() {
        reviewer = user();
        seller = user();
        product = jdbc.queryForObject("""
                insert into catalog.product(category_id, product_name, price, status, review_status, sales_channel)
                values ((select min(category_id) from catalog.category), 'Original', 100, 'DRAFT',
                    'PENDING_REVIEW', 'DIRECT_SALE') returning product_id
                """, Long.class);
        long warehouse = jdbc.queryForObject("""
                insert into catalog.warehouse(warehouse_name, warehouse_address)
                values ('Review test', 'Test') returning warehouse_id
                """, Long.class);
        jdbc.update("""
                insert into catalog.inventory(user_id, warehouse_id, product_id, total_quantity)
                values (?, ?, ?, 1)
                """, seller, warehouse, product);
        productId = PublicId.format(PublicId.PRODUCT, product);
    }

    @Test
    void approveCompletesTaskAndStoresAuditAndHistory() throws Exception {
        long task = claim("PRODUCT_REVIEW", "PRODUCT", product, "1 hour");
        assertEquals(productId, service.getForReview(reviewer, productId).get("product_id"));
        Cookie buyer = token(user(), "BUYER", List.of(), List.of("PRODUCT.VIEW"));
        mvc.perform(get("/api/v1/product/{id}", productId).cookie(buyer)).andExpect(status().isNotFound());
        assertEquals("APPROVED", service.approve(reviewer, productId).get("review_status"));
        entityManager.flush();
        entityManager.clear();
        mvc.perform(get("/api/v1/product/{id}", productId).cookie(buyer)).andExpect(status().isOk());
        assertEquals("ACTIVE", jdbc.queryForObject(
                "select status from catalog.product where product_id = ?", String.class, product));
        assertDecision(task, "APPROVED");
    }

    @Test
    void rejectRequiresReasonAndSellerCanReadOnlyOwnHistory() throws Exception {
        long task = claim("PRODUCT_REVIEW", "PRODUCT", product, "1 hour");
        assertStatus(HttpStatus.BAD_REQUEST, () -> service.reject(reviewer, productId, " "));
        assertEquals("IN_PROGRESS", taskStatus(task));
        assertEquals("REJECTED", service.reject(reviewer, productId, "  Blurry images  ").get("review_status"));
        var history = (List<?>) service.sellerHistory(seller, productId).get("data");
        var decision = (Map<?, ?>) history.getFirst();
        assertEquals("Blurry images", decision.get("reason"));
        assertEquals("Review Staff", decision.get("reviewer"));
        assertStatus(HttpStatus.NOT_FOUND, () -> service.sellerHistory(reviewer, productId));
        mvc.perform(get("/api/v1/product/{id}/review-history", productId)
                .cookie(token(seller, "SELLER", List.of(), List.of()))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/product/{id}/review-history", productId)
                .cookie(token(user(), "SELLER", List.of(), List.of()))).andExpect(status().isNotFound());
        assertDecision(task, "REJECTED");
    }

    @Test
    void expiredAndOtherAssigneeCannotDecide() {
        long task = claim("PRODUCT_REVIEW", "PRODUCT", product, "-1 minute");
        assertStatus(HttpStatus.CONFLICT, () -> service.approve(reviewer, productId));
        jdbc.update("update ops.staff_task set lease_expires_at = now() + interval '1 hour' where task_id = ?", task);
        assertStatus(HttpStatus.CONFLICT, () -> service.reject(seller, productId, "Not mine"));
        assertEquals("IN_PROGRESS", taskStatus(task));
    }

    @Test
    void rejectedRevisionKeepsPublishedProduct() {
        long revision = revision();
        long task = claim("PRODUCT_REVISION_REVIEW", "PRODUCT_REVISION", revision, "1 hour");
        var result = service.reject(reviewer, productId, "Keep the original");
        assertEquals("APPROVED", result.get("review_status"));
        assertEquals("REJECTED", result.get("revision_status"));
        assertEquals("Original", name());
        assertDecision(task, "REJECTED");
    }

    @Test
    void approvedRevisionAppliesProposedFields() {
        long revision = revision();
        long task = claim("PRODUCT_REVISION_REVIEW", "PRODUCT_REVISION", revision, "1 hour");
        assertEquals("APPROVED", service.approve(reviewer, productId).get("revision_status"));
        assertEquals("Updated", name());
        assertDecision(task, "APPROVED");
    }

    @Test
    void financeCannotApproveEvenWithAClaimedTask() throws Exception {
        long task = claim("PRODUCT_REVIEW", "PRODUCT", product, "1 hour");
        String token = jwt.createAccessToken(reviewer, List.of("STAFF"), List.of("FINANCE"), List.of("TASK.VIEW"));
        mvc.perform(post("/api/v1/staff/products/{id}/approve", productId)
                .cookie(new Cookie(AuthCookieFactory.ACCESS_COOKIE, token))).andExpect(status().isForbidden());
        assertEquals("IN_PROGRESS", taskStatus(task));
    }

    private Cookie token(long userId, String role, List<String> groups, List<String> permissions) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE,
                jwt.createAccessToken(userId, List.of(role), groups, permissions));
    }

    private long revision() {
        jdbc.update("update catalog.product set review_status = 'APPROVED', status = 'ACTIVE' where product_id = ?", product);
        return jdbc.queryForObject("""
                insert into catalog.product_revision(product_id, payload)
                values (?, '{"productName":"Updated","price":200,"totalQuantity":2}'::jsonb) returning revision_id
                """, Long.class, product);
    }

    private long claim(String type, String refType, long refId, String interval) {
        return jdbc.queryForObject("""
                insert into ops.staff_task(queue, task_type, ref_type, ref_id, title, status, assignee_id,
                    claimed_at, lease_expires_at)
                values ('REVIEW', ?, ?, ?, 'Test review', 'IN_PROGRESS', ?, now(), now() + cast(? as interval))
                returning task_id
                """, Long.class, type, refType, refId, reviewer, interval);
    }

    private long user() {
        String name = "review-it-" + UUID.randomUUID();
        return jdbc.queryForObject("""
                insert into identity.users(user_name, password, user_mail) values (?, 'x', ?) returning user_id
                """, Long.class, name, name + "@example.com");
    }

    private String taskStatus(long task) {
        return jdbc.queryForObject("select status from ops.staff_task where task_id = ?", String.class, task);
    }

    private String name() {
        return jdbc.queryForObject("select product_name from catalog.product where product_id = ?", String.class, product);
    }

    private void assertDecision(long task, String decision) {
        assertEquals("DONE", taskStatus(task));
        assertEquals(decision, jdbc.queryForObject(
                "select decision from catalog.product_review_history where product_id = ?", String.class, product));
        assertEquals("PRODUCT_" + decision, jdbc.queryForObject(
                "select action from audit.audit_log where target_type = 'PRODUCT' and target_id = ?", String.class, productId));
    }

    private void assertStatus(HttpStatus expected, Runnable action) {
        assertEquals(expected, assertThrows(ApiException.class, action::run).getStatus());
    }
}
