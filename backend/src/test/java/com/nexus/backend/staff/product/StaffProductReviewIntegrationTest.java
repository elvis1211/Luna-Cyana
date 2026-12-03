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
        jdbc.update("update catalog.product set shipping_weight_grams=750,shipping_length_cm=25,shipping_width_cm=18,shipping_height_cm=12 where product_id=?",product);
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
    void sellerParcelMeasurementsRoundTripAndApprovedChangesWaitForReview() throws Exception {
        Cookie sellerCookie=token(seller,"SELLER",List.of(),List.of());
        long category=jdbc.queryForObject("select min(category_id) from catalog.category",Long.class);
        String body="""
                {"categoryId":"%s","productName":"Measured item","description":"Valid description for a measured parcel item",
                 "productBranch":"Khác","price":1000,"totalQuantity":1,"salesChannel":"DIRECT_SALE",
                 "shippingWeightGrams":750,"shippingLengthCm":25,"shippingWidthCm":18,"shippingHeightCm":12}
                """.formatted(category);
        String created=mvc.perform(post("/api/v1/product/create_product").cookie(sellerCookie)
                .contentType("application/json").content(body)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long measured=new tools.jackson.databind.ObjectMapper().readTree(created).path("productId").asLong();
        entityManager.flush(); entityManager.clear();
        mvc.perform(get("/api/v1/product/{id}",measured).cookie(sellerCookie))
                .andExpect(status().isOk()).andExpect(jsonPath("$.shippingWeightGrams").value(750))
                .andExpect(jsonPath("$.shippingLengthCm").value(25)).andExpect(jsonPath("$.shippingWidthCm").value(18))
                .andExpect(jsonPath("$.shippingHeightCm").value(12));
        jdbc.update("update catalog.product set review_status='APPROVED',status='ACTIVE' where product_id=?",measured);
        entityManager.clear();
        mvc.perform(put("/api/v1/product/{id}",measured).cookie(sellerCookie).contentType("application/json")
                .content(body.replace("750","1250"))).andExpect(status().isOk());
        entityManager.flush(); entityManager.clear();
        assertEquals(750,jdbc.queryForObject("select shipping_weight_grams from catalog.product where product_id=?",Integer.class,measured));
        long revision=jdbc.queryForObject("select revision_id from catalog.product_revision where product_id=? and status='PENDING_REVIEW'",Long.class,measured);
        assertEquals(1250,jdbc.queryForObject("select (payload->>'shippingWeightGrams')::integer from catalog.product_revision where revision_id=?",Integer.class,revision));
        jdbc.update("update ops.staff_task set status='IN_PROGRESS',assignee_id=?,claimed_at=now(),lease_expires_at=now()+interval '1 hour' where ref_type='PRODUCT_REVISION' and ref_id=?",reviewer,revision);
        service.approve(reviewer,PublicId.format(PublicId.PRODUCT,measured));
        entityManager.clear();
        mvc.perform(get("/api/v1/product/{id}",measured).cookie(sellerCookie))
                .andExpect(status().isOk()).andExpect(jsonPath("$.shippingWeightGrams").value(1250))
                .andExpect(jsonPath("$.shippingHeightCm").value(12));
        // Legacy paid/live lots may have no measurements. Only fill parcel data;
        // the active auction, product details and already agreed prices stay intact.
        jdbc.update("update catalog.product set shipping_weight_grams=null,shipping_length_cm=null,shipping_width_cm=null,shipping_height_cm=null where product_id=?",measured);
        long liveAuction=jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,start_price,bid_increment,status) values (?,now()-interval '1 hour',now()+interval '1 day',1000,100,'ACTIVE') returning auction_id",Long.class,measured);
        entityManager.clear();
        mvc.perform(put("/api/v1/product/{id}",measured).cookie(sellerCookie).contentType("application/json")
                .content(body.replace("Measured item","Different goods"))).andExpect(status().isConflict());
        mvc.perform(put("/api/v1/product/{id}",measured).cookie(sellerCookie).contentType("application/json")
                .content(body)).andExpect(status().isOk());
        entityManager.flush(); entityManager.clear();
        assertNull(jdbc.queryForObject("select shipping_weight_grams from catalog.product where product_id=?",Integer.class,measured));
        long fillRevision=jdbc.queryForObject("select revision_id from catalog.product_revision where product_id=? and status='PENDING_REVIEW'",Long.class,measured);
        jdbc.update("update ops.staff_task set status='IN_PROGRESS',assignee_id=?,claimed_at=now(),lease_expires_at=now()+interval '1 hour' where ref_type='PRODUCT_REVISION' and ref_id=?",reviewer,fillRevision);
        service.approve(reviewer,PublicId.format(PublicId.PRODUCT,measured));
        assertEquals(750,jdbc.queryForObject("select shipping_weight_grams from catalog.product where product_id=?",Integer.class,measured));
        assertEquals("Measured item",jdbc.queryForObject("select product_name from catalog.product where product_id=?",String.class,measured));
        assertEquals(0,new java.math.BigDecimal("1000").compareTo(jdbc.queryForObject("select start_price from auction.auction where auction_id=?",java.math.BigDecimal.class,liveAuction)));
    }

    @Test
    void lockedLegacyConsignmentCanFillMissingParcelWithoutChangingItsMetadata() throws Exception {
        jdbc.update("update catalog.product set review_status='APPROVED',status='ACTIVE',sales_channel='CONSIGNMENT',shipping_length_cm=null where product_id=?",product);
        long consignment=jdbc.queryForObject("insert into ops.consignment(product_id,seller_id,service_type,status) values (?,?,'ONLINE','SUBMITTED') returning consignment_id",Long.class,product,seller);
        Cookie sellerCookie=token(seller,"SELLER",List.of(),List.of());
        // Form của Seller dựa vào cờ này để mở chế độ "chỉ bổ sung số đo" (kể cả khi phiên đã kết thúc mà hồ sơ chưa đóng)
        mvc.perform(get("/api/v1/product/{id}",productId).cookie(sellerCookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.hasActiveConsignment").value(true))
                .andExpect(jsonPath("$.hasActiveAuction").value(false));
        long category=jdbc.queryForObject("select category_id from catalog.product where product_id=?",Long.class,product);
        String body="""
                {"categoryId":"%s","productName":"Original","description":null,"productBranch":null,
                 "price":100,"totalQuantity":1,"salesChannel":"CONSIGNMENT","imageUrls":[],
                 "shippingWeightGrams":750,"shippingLengthCm":25,"shippingWidthCm":18,"shippingHeightCm":12}
                """.formatted(category);
        // Giá không có trong danh sách: Kho Ký Gửi bỏ qua giá gửi lên (giá sàn khai báo khi gửi yêu cầu ký gửi)
        for (String changed:List.of(
                body.replace("\"totalQuantity\":1","\"totalQuantity\":2"),
                body.replace("\"shippingWeightGrams\":750","\"shippingWeightGrams\":800"),
                body.replace("\"productBranch\":null","\"productBranch\":\"Khác\""),
                body.replace("\"description\":null","\"description\":\"A changed legacy description\""))) {
            entityManager.clear();
            mvc.perform(put("/api/v1/product/{id}",productId).cookie(sellerCookie).contentType("application/json")
                    .content(changed)).andExpect(status().isConflict());
        }
        entityManager.clear();
        mvc.perform(put("/api/v1/product/{id}",productId).cookie(sellerCookie).contentType("application/json")
                .content(body)).andExpect(status().isOk());
        entityManager.flush(); entityManager.clear();
        assertNull(jdbc.queryForObject("select shipping_length_cm from catalog.product where product_id=?",Integer.class,product));
        long revision=jdbc.queryForObject("select revision_id from catalog.product_revision where product_id=? and status='PENDING_REVIEW'",Long.class,product);
        jdbc.update("update ops.staff_task set status='IN_PROGRESS',assignee_id=?,claimed_at=now(),lease_expires_at=now()+interval '1 hour' where ref_type='PRODUCT_REVISION' and ref_id=?",reviewer,revision);
        jdbc.update("update catalog.product set price=200 where product_id=?",product);
        assertStatus(HttpStatus.CONFLICT,() -> service.approve(reviewer,productId));
        assertNull(jdbc.queryForObject("select shipping_length_cm from catalog.product where product_id=?",Integer.class,product));
        jdbc.update("update catalog.product set price=100 where product_id=?",product);
        service.approve(reviewer,productId);
        assertEquals(25,jdbc.queryForObject("select shipping_length_cm from catalog.product where product_id=?",Integer.class,product));
        assertEquals(750,jdbc.queryForObject("select shipping_weight_grams from catalog.product where product_id=?",Integer.class,product));
        assertNull(jdbc.queryForObject("select product_branch from catalog.product where product_id=?",String.class,product));
        assertNull(jdbc.queryForObject("select description from catalog.product where product_id=?",String.class,product));
        assertEquals("SUBMITTED",jdbc.queryForObject("select status from ops.consignment where consignment_id=?",String.class,consignment));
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
    void contentRevisionIsNotAppliedOnceTheProductIsConsigned() {
        // QA nghi ngờ 27/11: bản sửa gửi trước khi ký gửi, duyệt sau khi đã lên lịch -> đổi nội dung lô đã định giá
        long revision = revision();
        jdbc.update("insert into ops.consignment(product_id, seller_id, service_type, status) values (?, ?, 'ONLINE', 'SCHEDULED')", product, seller);
        claim("PRODUCT_REVISION_REVIEW", "PRODUCT_REVISION", revision, "1 hour");
        assertStatus(HttpStatus.CONFLICT, () -> service.approve(reviewer, productId));
        assertEquals("PENDING_REVIEW", jdbc.queryForObject("select status from catalog.product_revision where revision_id = ?", String.class, revision));
        org.junit.jupiter.api.Assertions.assertNotEquals("Updated", name(), "nội dung lô không đổi");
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
