package com.nexus.backend.inventory;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.common.util.PublicId;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

/** GET /product/my_products: lọc kênh / trạng thái duyệt / danh mục, sắp xếp giá và tồn kho, phân trang, cô lập theo seller. */
@SpringBootTest
@Transactional
class SellerMyProductsFilterIntegrationTest {
    private static final String MY_PRODUCTS = "/api/v1/product/my_products";

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private WebApplicationContext context;

    @Autowired
    @Qualifier("springSecurityFilterChain")
    private Filter security;

    @Autowired
    private JwtService jwt;

    private MockMvc mvc;
    private long warehouse;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        warehouse = jdbc.queryForObject("""
                insert into catalog.warehouse (warehouse_name, warehouse_address)
                values ('My products filter test', 'Test') returning warehouse_id
                """, Long.class);
    }

    @Test
    @DisplayName("Không lọc: Seller thấy đủ mọi kênh và mọi trạng thái, kể cả ký gửi đã duyệt")
    void noFilterReturnsEveryChannelAndStatus() throws Exception {
        long seller = createUser();
        String kw = "mp-all-" + UUID.randomUUID();
        for (String channel : new String[] {"DIRECT_SALE", "CONSIGNMENT", null}) {
            for (String review : new String[] {"DRAFT", "PENDING_REVIEW", "APPROVED", "REJECTED"}) {
                createOwned(seller, kw + "-" + channel + "-" + review, channel, review, 1000, 1);
            }
        }
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).cookie(sellerCookie(seller)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(12))
                .andExpect(jsonPath("$.items[?(@.sales_channel=='CONSIGNMENT' && @.review_status=='APPROVED')]").exists());
    }

    @Test
    @DisplayName("Lọc theo từng kênh bán")
    void filtersBySalesChannel() throws Exception {
        long seller = createUser();
        String kw = "mp-channel-" + UUID.randomUUID();
        for (String channel : new String[] {"DIRECT_SALE", "CONSIGNMENT"}) {
            createOwned(seller, kw + "-" + channel + "-1", channel, "APPROVED", 1000, 1);
            createOwned(seller, kw + "-" + channel + "-2", channel, "DRAFT", 1000, 1);
        }
        for (String channel : new String[] {"DIRECT_SALE", "CONSIGNMENT"}) {
            mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("sales_channel", channel).cookie(sellerCookie(seller)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(2))
                    .andExpect(jsonPath("$.items[?(@.sales_channel!='" + channel + "')]").isEmpty());
        }
    }

    @Test
    @DisplayName("Lọc theo từng trạng thái duyệt và kết hợp với kênh")
    void filtersByReviewStatusAndCombined() throws Exception {
        long seller = createUser();
        String kw = "mp-review-" + UUID.randomUUID();
        for (String channel : new String[] {"DIRECT_SALE", "CONSIGNMENT"}) {
            for (String review : new String[] {"DRAFT", "PENDING_REVIEW", "APPROVED", "REJECTED"}) {
                createOwned(seller, kw + "-" + channel + "-" + review, channel, review, 1000, 1);
            }
        }
        for (String review : new String[] {"DRAFT", "PENDING_REVIEW", "APPROVED", "REJECTED"}) {
            mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("review_status", review).cookie(sellerCookie(seller)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(2))
                    .andExpect(jsonPath("$.items[?(@.review_status!='" + review + "')]").isEmpty());
        }
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("sales_channel", "CONSIGNMENT")
                        .param("review_status", "APPROVED").cookie(sellerCookie(seller)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].sales_channel").value("CONSIGNMENT"))
                .andExpect(jsonPath("$.items[0].review_status").value("APPROVED"));
    }

    @Test
    @DisplayName("Seller khác không thấy sản phẩm của nhau, kể cả khi lọc")
    void sellersCannotSeeEachOther() throws Exception {
        long sellerA = createUser();
        long sellerB = createUser();
        String kw = "mp-isolation-" + UUID.randomUUID();
        createOwned(sellerA, kw + "-A", "DIRECT_SALE", "APPROVED", 1000, 1);
        createOwned(sellerB, kw + "-B", "DIRECT_SALE", "APPROVED", 1000, 1);
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).cookie(sellerCookie(sellerA)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].product_name").value(kw + "-A"));
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("sales_channel", "DIRECT_SALE")
                        .param("review_status", "APPROVED").cookie(sellerCookie(sellerB)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].product_name").value(kw + "-B"));
    }

    @Test
    @DisplayName("Sắp xếp theo giá và tồn kho, tăng và giảm")
    void sortsByPriceAndQuantity() throws Exception {
        long seller = createUser();
        String kw = "mp-sort-" + UUID.randomUUID();
        createOwned(seller, kw + "-mid", "DIRECT_SALE", "APPROVED", 2000, 20);
        createOwned(seller, kw + "-low", "DIRECT_SALE", "APPROVED", 1000, 30);
        createOwned(seller, kw + "-high", "DIRECT_SALE", "APPROVED", 3000, 10);
        assertOrder(seller, kw, "price", "asc", "low", "mid", "high");
        assertOrder(seller, kw, "price", "desc", "high", "mid", "low");
        assertOrder(seller, kw, "quantity", "asc", "high", "mid", "low");
        assertOrder(seller, kw, "quantity", "desc", "low", "mid", "high");
    }

    @Test
    @DisplayName("Tồn kho chỉ tính phần của chính seller khi sắp xếp")
    void quantitySortIgnoresOtherSellersStock() throws Exception {
        long sellerA = createUser();
        long sellerB = createUser();
        String kw = "mp-qty-own-" + UUID.randomUUID();
        long shared = createOwned(sellerA, kw + "-shared", "DIRECT_SALE", "APPROVED", 1000, 5);
        createOwned(sellerA, kw + "-other", "DIRECT_SALE", "APPROVED", 1000, 8);
        jdbc.update("""
                insert into catalog.inventory (user_id, warehouse_id, product_id, sku, total_quantity)
                values (?, ?, ?, ?, 500)
                """, sellerB, warehouse, shared, "SKU-" + UUID.randomUUID());
        assertOrder(sellerA, kw, "quantity", "asc", "shared", "other");
    }

    @Test
    @DisplayName("Seller có hơn 100 sản phẩm: duyệt hết các trang thì thấy đủ, total đúng")
    void paginatesBeyondOneHundredProducts() throws Exception {
        long seller = createUser();
        String kw = "mp-many-" + UUID.randomUUID();
        for (int i = 0; i < 105; i++) {
            createOwned(seller, kw + "-" + i, i % 2 == 0 ? "DIRECT_SALE" : "CONSIGNMENT", "APPROVED", 1000 + i, 1);
        }
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("page", "1").param("size", "100").cookie(sellerCookie(seller)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(105))
                .andExpect(jsonPath("$.items.length()").value(100));
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("page", "2").param("size", "100").cookie(sellerCookie(seller)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.items.length()").value(5));
        // lọc phía server cho ra đúng 53 sản phẩm bán thẳng (i chẵn: 0..104)
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("sales_channel", "DIRECT_SALE").param("size", "100")
                        .cookie(sellerCookie(seller)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(53));
    }

    @Test
    @DisplayName("Lọc theo category_id (và categoryId cũ)")
    void filtersByCategory() throws Exception {
        long seller = createUser();
        String kw = "mp-cat-" + UUID.randomUUID();
        createOwned(seller, kw, "DIRECT_SALE", "APPROVED", 1000, 1);
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        String sameCategory = PublicId.format(PublicId.CATEGORY, category);
        String otherCategory = PublicId.format(PublicId.CATEGORY, category + 100000);
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("category_id", sameCategory).cookie(sellerCookie(seller)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("categoryId", sameCategory).cookie(sellerCookie(seller)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("category_id", otherCategory).cookie(sellerCookie(seller)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
    }

    @Test
    @DisplayName("Tham số cũ keyword, page, size, sortBy=createdAt vẫn chạy; giá trị sai trả 400")
    void legacyParametersAndValidation() throws Exception {
        long seller = createUser();
        String kw = "mp-legacy-" + UUID.randomUUID();
        createOwned(seller, kw + "-1", "DIRECT_SALE", "APPROVED", 1000, 1);
        createOwned(seller, kw + "-2", "CONSIGNMENT", "DRAFT", 1000, 1);
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("page", "2").param("size", "1").cookie(sellerCookie(seller)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items.length()").value(1));
        mvc.perform(get(MY_PRODUCTS).param("keyword", kw).param("sortBy", "createdAt").param("order", "asc")
                        .cookie(sellerCookie(seller)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2));
        mvc.perform(get(MY_PRODUCTS).param("sales_channel", "WHOLESALE").cookie(sellerCookie(seller)))
                .andExpect(status().isBadRequest());
        mvc.perform(get(MY_PRODUCTS).param("review_status", "UNKNOWN").cookie(sellerCookie(seller)))
                .andExpect(status().isBadRequest());
        mvc.perform(get(MY_PRODUCTS).param("sortBy", "name").cookie(sellerCookie(seller)))
                .andExpect(status().isBadRequest());
    }

    private void assertOrder(long seller, String kw, String sortBy, String order, String... suffixes) throws Exception {
        var request = get(MY_PRODUCTS).param("keyword", kw).param("sortBy", sortBy).param("order", order)
                .cookie(sellerCookie(seller));
        var result = mvc.perform(request).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(suffixes.length));
        for (int i = 0; i < suffixes.length; i++) {
            result.andExpect(jsonPath("$.items[" + i + "].product_name").value(kw + "-" + suffixes[i]));
        }
    }

    private long createOwned(long seller, String name, String channel, String review, int price, int quantity) {
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                select min(category_id), ?, ?, 'ACTIVE', ?, ? from catalog.category
                returning product_id
                """, Long.class, name, price, review, channel);
        jdbc.update("""
                insert into catalog.inventory (user_id, warehouse_id, product_id, sku, total_quantity)
                values (?, ?, ?, ?, ?)
                """, seller, warehouse, product, "SKU-" + UUID.randomUUID(), quantity);
        return product;
    }

    private long createUser() {
        String name = "my-products-" + UUID.randomUUID();
        return jdbc.queryForObject("""
                insert into identity.users (user_name, password, user_mail)
                values (?, 'test', ?) returning user_id
                """, Long.class, name, name + "@example.test");
    }

    private Cookie sellerCookie(long userId) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(userId, List.of("SELLER"), List.of()));
    }
}
