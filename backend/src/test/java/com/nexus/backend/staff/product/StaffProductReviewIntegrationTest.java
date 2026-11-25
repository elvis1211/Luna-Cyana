package com.nexus.backend.staff.product;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.review.service.StaffReviewService;
import com.nexus.backend.staff.product.service.StaffProductReviewService;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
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
    void sellerSubmitsStaffRejectsSellerResubmitsAndStaffApproves() throws Exception {
        jdbc.update("""
                update catalog.product set review_status = 'DRAFT',
                    description = 'Valid description for direct sale' where product_id = ?
                """, product);
        jdbc.update("""
                insert into identity.role_user (role_id, user_id)
                select role_id, ? from identity.role where role_name = 'STAFF'
                """, reviewer);
        jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, 'REVIEW')", reviewer);
        Cookie sellerCookie = token(seller, "SELLER", List.of(), List.of());
        Cookie reviewCookie = token(reviewer, "STAFF", List.of("REVIEW"),
                List.of("TASK.VIEW", "TASK.CLAIM", "PRODUCT.REVIEW", "PRODUCT.APPROVE", "PRODUCT.REJECT"));
        mvc.perform(multipart("/api/v1/product/{id}/images", product)
                .file(new MockMultipartFile("files", "one.jpg", "image/jpeg", new byte[] {(byte) 0xff, (byte) 0xd8, (byte) 0xff, 1}))
                .file(new MockMultipartFile("files", "two.jpg", "image/jpeg", new byte[] {(byte) 0xff, (byte) 0xd8, (byte) 0xff, 2}))
                .file(new MockMultipartFile("files", "three.jpg", "image/jpeg", new byte[] {(byte) 0xff, (byte) 0xd8, (byte) 0xff, 3}))
                .cookie(sellerCookie)).andExpect(status().isCreated());
        // Một sản phẩm không được có hai ảnh giống hệt (so nội dung, đổi tên file vẫn bị chặn)
        mvc.perform(multipart("/api/v1/product/{id}/images", product)
                .file(new MockMultipartFile("files", "copy-of-one.jpg", "image/jpeg", new byte[] {(byte) 0xff, (byte) 0xd8, (byte) 0xff, 1}))
                .cookie(sellerCookie)).andExpect(status().isBadRequest());

        long firstTask = submitAndClaim(sellerCookie, reviewCookie);
        String imagePath = java.net.URI.create(jdbc.queryForObject("""
                select image_url from catalog.product_image where product_id = ? and is_primary
                """, String.class, product)).getPath();
        mvc.perform(get(imagePath)).andExpect(status().isNotFound());
        mvc.perform(get(imagePath).cookie(reviewCookie)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/staff/review/requests/{id}/reject", StaffReviewService.requestId(firstTask))
                .cookie(reviewCookie).contentType("application/json").content("{\"reason\":\"Image is blurry\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.reject_reason").value("Image is blurry"));
        mvc.perform(get(imagePath).cookie(reviewCookie)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/product/{id}/review-history", productId).cookie(sellerCookie))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].reason").value("Image is blurry"));

        long category = jdbc.queryForObject("select category_id from catalog.product where product_id = ?",
                Long.class, product);
        entityManager.clear(); // Mỗi request thực tế dùng persistence context riêng.
        mvc.perform(put("/api/v1/product/{id}", productId).cookie(sellerCookie).contentType("application/json")
                .content("""
                        {"categoryId":"%d","productName":"Edited after rejection","productBranch":"Khác",
                         "description":"Updated description for direct sale","price":100,"totalQuantity":1}
                        """.formatted(category)))
                .andExpect(status().isOk());
        long nextTask = submitAndClaim(sellerCookie, reviewCookie);
        assertNotEquals(firstTask, nextTask);
        mvc.perform(post("/api/v1/staff/review/requests/{id}/approve", StaffReviewService.requestId(firstTask))
                .cookie(reviewCookie)).andExpect(status().isConflict());
        mvc.perform(post("/api/v1/staff/review/requests/{id}/approve", StaffReviewService.requestId(nextTask))
                .cookie(reviewCookie)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APPROVED"));
        entityManager.clear();
        mvc.perform(get("/api/v1/product/{id}", productId)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/product/{id}/review-history", productId).cookie(sellerCookie))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(2))
                .andExpect(jsonPath("$.data[0].decision").value("APPROVED"));
    }

    private long submitAndClaim(Cookie sellerCookie, Cookie reviewCookie) throws Exception {
        entityManager.clear();
        mvc.perform(post("/api/v1/product/{id}/submit-review", productId).cookie(sellerCookie))
                .andExpect(status().isOk()).andExpect(jsonPath("$.reviewStatus").value("PENDING_REVIEW"));
        long task = jdbc.queryForObject("""
                select task_id from ops.staff_task where ref_type = 'PRODUCT' and ref_id = ? and status = 'OPEN'
                """, Long.class, product);
        mvc.perform(post("/api/v1/staff/tasks/{id}/claim", task).cookie(reviewCookie)).andExpect(status().isOk());
        return task;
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
        assertEquals("REV-SERIAL", jdbc.queryForObject(
                "select serial_number from catalog.product where product_id = ?", String.class, product));
        assertDecision(task, "APPROVED");
    }

    @Test
    void contentOnlyRevisionKeepsTheLatestPriceAndReplacesImages() {
        // v0.8 BR-MOD-04: bản sửa chỉ có nội dung + ảnh; giá Seller đổi sau đó (áp dụng ngay) không bị ghi đè khi duyệt
        jdbc.update("update catalog.product set review_status = 'APPROVED', status = 'ACTIVE' where product_id = ?", product);
        for (int i = 1; i <= 3; i++) {
            jdbc.update("insert into catalog.product_image(product_id, image_url, is_primary, display_order) values (?, ?, ?, ?)",
                    product, "/images/old-" + i + ".jpg", i == 1, i);
        }
        long revision = jdbc.queryForObject("""
                insert into catalog.product_revision(product_id, payload)
                values (?, '{"productName":"Updated","imageUrls":["/images/n1.jpg","/images/n2.jpg","/images/n3.jpg"]}'::jsonb)
                returning revision_id""", Long.class, product);
        jdbc.update("update catalog.product set price = 250 where product_id = ?", product);
        claim("PRODUCT_REVISION_REVIEW", "PRODUCT_REVISION", revision, "1 hour");
        assertEquals("APPROVED", service.approve(reviewer, productId).get("revision_status"));
        assertEquals("Updated", name());
        assertEquals(0, new java.math.BigDecimal("250").compareTo(jdbc.queryForObject(
                "select price from catalog.product where product_id = ?", java.math.BigDecimal.class, product)));
        assertEquals(List.of("/images/n1.jpg", "/images/n2.jpg", "/images/n3.jpg"), jdbc.queryForList(
                "select image_url from catalog.product_image where product_id = ? order by display_order", String.class, product));
        assertEquals("/images/n1.jpg", jdbc.queryForObject(
                "select image_url from catalog.product_image where product_id = ? and is_primary", String.class, product));
    }

    @Autowired com.nexus.backend.product.repository.ProductRepository products;

    @Test
    void activeConsignmentLocksTheProduct() {
        jdbc.update("update catalog.product set review_status = 'APPROVED', status = 'ACTIVE', sales_channel = 'CONSIGNMENT' where product_id = ?", product);
        assertEquals(false, products.hasActiveConsignment(product));
        long consignment = jdbc.queryForObject("""
                insert into ops.consignment(product_id, seller_id, service_type, status) values (?, ?, 'ONLINE', 'SUBMITTED')
                returning consignment_id""", Long.class, product, seller);
        assertEquals(true, products.hasActiveConsignment(product));
        jdbc.update("update ops.consignment set status = 'WITHDRAWN' where consignment_id = ?", consignment);
        assertEquals(false, products.hasActiveConsignment(product));
        // UNSOLD đang chờ tái đấu giá vẫn khoá
        jdbc.update("update ops.consignment set status = 'UNSOLD', relist_request = '{}'::jsonb where consignment_id = ?", consignment);
        assertEquals(true, products.hasActiveConsignment(product));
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
                values (?, '{"productName":"Updated","price":200,"totalQuantity":1,"serialNumber":"REV-SERIAL"}'::jsonb) returning revision_id
                """, Long.class, product);
    }

    private long claim(String type, String refType, long refId, String interval) {
        return jdbc.queryForObject("""
                insert into ops.staff_task(queue, task_type, ref_type, ref_id, status, assignee_id,
                    claimed_at, lease_expires_at)
                values ('REVIEW', ?, ?, ?, 'IN_PROGRESS', ?, now(), now() + cast(? as interval))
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
        assertEquals(decision, jdbc.queryForObject("""
                select result from ops.staff_task where task_id = ? and lease_expires_at is null
                """, String.class, task));
        assertEquals(decision, jdbc.queryForObject(
                "select decision from catalog.product_review_history where product_id = ? and task_id = ?",
                String.class, product, task));
        assertEquals("PRODUCT_" + decision, jdbc.queryForObject(
                "select action from audit.audit_log where target_type = 'PRODUCT' and target_id = ?", String.class, productId));
    }

    private void assertStatus(HttpStatus expected, Runnable action) {
        assertEquals(expected, assertThrows(ApiException.class, action::run).getStatus());
    }
}
