package com.nexus.backend.product;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.common.config.StorageProperties;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.product.enums.ReviewStatus;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest(properties = "app.storage.image-dir=target/product-public-endpoint-test-images")
@Transactional
class ProductPublicEndpointsIntegrationTest {
    private static final String PRODUCT_LIST = "/api/v1/product/product_list";

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private WebApplicationContext context;

    @Autowired
    @Qualifier("springSecurityFilterChain")
    private Filter security;

    @Autowired
    private JwtService jwt;

    @Autowired
    private StorageProperties storage;

    private MockMvc mvc;
    private long warehouse;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        warehouse = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values ('Public endpoint test', 'Test') returning warehouse_id",
                Long.class);
    }

    @Test
    void guestAndBuyerOnlySeeApprovedProductsInFilteredList() throws Exception {
        String name = "public-list-" + UUID.randomUUID();
        long approved = 0;
        long owner = createUser();
        for (ReviewStatus reviewStatus : ReviewStatus.values()) {
            long product = createProduct(name + "-" + reviewStatus, reviewStatus);
            // Còn hàng (danh sách Mua trên sàn ẩn sản phẩm hết hàng)
            jdbc.update("""
                    insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity)
                    values (?, ?, ?, 1)""", owner, warehouse, product);
            if (reviewStatus == ReviewStatus.APPROVED) {
                approved = product;
            }
        }
        String approvedId = PublicId.format(PublicId.PRODUCT, approved);
        mvc.perform(get(PRODUCT_LIST).param("keyword", name).param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].productId").value(approvedId));
        mvc.perform(get(PRODUCT_LIST).param("keyword", name).param("minPrice", "1000")
                        .param("maxPrice", "1000").cookie(accessCookie(createUser(), "BUYER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].productId").value(approvedId));
        mvc.perform(get(PRODUCT_LIST).param("minPrice", "1001").param("maxPrice", "1000"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void directImageAccessChecksReviewStatusAndOwnership() throws Exception {
        long buyer = createUser();
        long owner = createUser();
        long warehouse = jdbc.queryForObject("""
                insert into catalog.warehouse (warehouse_name, warehouse_address)
                values ('Review image test', 'Test') returning warehouse_id
                """, Long.class);
        for (ReviewStatus reviewStatus : ReviewStatus.values()) {
            long product = createProduct("review-image-test", reviewStatus);
            jdbc.update("""
                    insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity)
                    values (?, ?, ?, 1)
                    """, owner, warehouse, product);
            String fileName = "product-" + product + "-" + UUID.randomUUID() + ".png";
            String urlPath = storage.imageUrlPath() + "/" + fileName;
            Path file = Path.of(storage.imageDir()).resolve(fileName);
            byte[] bytes = {1, 2, 3};
            Files.write(file, bytes);
            try {
                mvc.perform(get(urlPath)).andExpect(status().isNotFound());
                jdbc.update("insert into catalog.product_image (product_id, image_url) values (?, ?)",
                        product, "http://previous-image-host.test:5000" + urlPath);
                if (reviewStatus == ReviewStatus.APPROVED) {
                    mvc.perform(get(urlPath)).andExpect(status().isOk()).andExpect(content().bytes(bytes));
                    mvc.perform(get(urlPath).cookie(accessCookie(buyer, "BUYER")))
                            .andExpect(status().isOk());
                } else {
                    mvc.perform(get(urlPath)).andExpect(status().isNotFound());
                    mvc.perform(head(urlPath)).andExpect(status().isNotFound());
                    mvc.perform(get(urlPath).cookie(accessCookie(buyer, "BUYER")))
                            .andExpect(status().isNotFound());
                }
                mvc.perform(get(urlPath).cookie(accessCookie(owner, "SELLER")))
                        .andExpect(status().isOk())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(content().bytes(bytes));
            } finally {
                Files.deleteIfExists(file);
            }
        }
    }

    @Test
    @org.junit.jupiter.api.DisplayName("Ảnh mới trong yêu cầu sửa đang chờ duyệt: chủ sản phẩm và người duyệt đang giữ task xem được, người khác thì không")
    void pendingRevisionImageIsVisibleToOwnerAndReviewer() throws Exception {
        long owner = createUser();
        long reviewer = createUser();
        long other = createUser();
        long product = createProduct("revision-image-test", ReviewStatus.APPROVED);
        jdbc.update("""
                insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity)
                values (?, ?, ?, 1)""", owner, warehouse, product);
        String fileName = "product-" + product + "-" + UUID.randomUUID() + ".png";
        String urlPath = storage.imageUrlPath() + "/" + fileName;
        Path file = Path.of(storage.imageDir()).resolve(fileName);
        Files.write(file, new byte[] {1, 2, 3});
        try {
            long revision = jdbc.queryForObject("""
                    insert into catalog.product_revision (product_id, payload) values (?, cast(? as jsonb)) returning revision_id""",
                    Long.class, product, "{\"imageUrls\": [\"http://localhost:5000" + urlPath + "\"]}");
            jdbc.update("""
                    insert into ops.staff_task (queue, task_type, ref_type, ref_id, status, assignee_id, claimed_at, lease_expires_at)
                    values ('REVIEW', 'PRODUCT_REVISION_REVIEW', 'PRODUCT_REVISION', ?, 'IN_PROGRESS', ?, now(), now() + interval '1 hour')""",
                    revision, reviewer);
            Cookie reviewerCookie = new Cookie(AuthCookieFactory.ACCESS_COOKIE,
                    jwt.createAccessToken(reviewer, List.of("STAFF"), List.of("PRODUCT.REVIEW")));
            mvc.perform(get(urlPath).cookie(accessCookie(owner, "SELLER"))).andExpect(status().isOk());
            mvc.perform(get(urlPath).cookie(reviewerCookie)).andExpect(status().isOk());
            mvc.perform(get(urlPath).cookie(accessCookie(other, "BUYER"))).andExpect(status().isNotFound());
            mvc.perform(get(urlPath)).andExpect(status().isNotFound());
            // Yêu cầu đã xử lý xong (không còn chờ duyệt) mà ảnh chưa vào sản phẩm: không phục vụ nữa
            jdbc.update("update catalog.product_revision set status = 'REJECTED' where revision_id = ?", revision);
            mvc.perform(get(urlPath).cookie(reviewerCookie)).andExpect(status().isNotFound());
        } finally {
            Files.deleteIfExists(file);
        }
    }

    @Test
    void legacyEncodedImageUrlFollowsItsProductReviewStatus() throws Exception {
        String fileName = "legacy " + UUID.randomUUID() + ".png";
        URI url = new URI(null, null, storage.imageUrlPath() + "/" + fileName, null);
        Path file = Path.of(storage.imageDir()).resolve(fileName);
        Files.write(file, new byte[] {1, 2, 3});
        try {
            mvc.perform(get(url)).andExpect(status().isOk());
            long product = createProduct("legacy-image", ReviewStatus.PENDING_REVIEW);
            jdbc.update("insert into catalog.product_image (product_id, image_url) values (?, ?)",
                    product, "http://previous-image-host.test:5000" + url.toASCIIString());
            mvc.perform(get(url)).andExpect(status().isNotFound());
            jdbc.update("update catalog.product set review_status = 'APPROVED' where product_id = ?", product);
            mvc.perform(get(url)).andExpect(status().isOk());
        } finally {
            Files.deleteIfExists(file);
        }
    }

    private long createProduct(String name, ReviewStatus reviewStatus) {
        return jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                select min(category_id), ?, 1000, 'ACTIVE', ?, 'DIRECT_SALE' from catalog.category
                returning product_id
                """, Long.class, name, reviewStatus.name());
    }

    private long createUser() {
        String name = "review-image-" + UUID.randomUUID();
        return jdbc.queryForObject("""
                insert into identity.users (user_name, password, user_mail)
                values (?, 'test', ?) returning user_id
                """, Long.class, name, name + "@example.test");
    }

    private Cookie accessCookie(long userId, String role) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(userId, List.of(role), List.of()));
    }
}
