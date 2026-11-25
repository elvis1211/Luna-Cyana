package com.nexus.backend.shop;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.common.util.PublicId;
import jakarta.servlet.Filter;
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

/** Trang cửa hàng: hồ sơ công khai của người bán và lọc sản phẩm / phiên theo người bán. */
@SpringBootTest
@Transactional
class PublicShopIntegrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private WebApplicationContext context;

    @Autowired
    @Qualifier("springSecurityFilterChain")
    private Filter security;

    private MockMvc mvc;
    private long seller;
    private long otherSeller;
    private long warehouse;
    private String tag;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        tag = "shop-" + UUID.randomUUID();
        seller = user("SELLER");
        otherSeller = user("SELLER");
        jdbc.update("insert into identity.profile (user_id, full_name) values (?, 'Cửa Hàng Thử')", seller);
        warehouse = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values (?, 'T') returning warehouse_id",
                Long.class, tag);
    }

    private long user(String role) {
        String name = "zq-shop-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        return id;
    }

    private long product(long owner, String channel) {
        long id = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                select min(category_id), ?, 1000000, 'ACTIVE', 'APPROVED', ? from catalog.category returning product_id""",
                Long.class, tag + "-" + UUID.randomUUID(), channel);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)", owner, warehouse, id);
        return id;
    }

    private long auction(long product, String status) {
        return jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, start_price, bid_increment, status)
                values (?, now() - interval '1 hour', now() + interval '1 day', 1000000, 50000, ?) returning auction_id""",
                Long.class, product, status);
    }

    @Test
    @DisplayName("Hồ sơ cửa hàng: tên, điểm uy tín Seller, số sản phẩm đang bán và phiên đang/sắp diễn ra, không lộ email")
    void profileShowsShopSummary() throws Exception {
        product(seller, "DIRECT_SALE");
        product(seller, "DIRECT_SALE");
        auction(product(seller, "CONSIGNMENT"), "ACTIVE");
        auction(product(seller, "CONSIGNMENT"), "DRAFT"); // chưa duyệt: không tính
        product(otherSeller, "DIRECT_SALE");

        mvc.perform(get("/api/v1/sellers/" + PublicId.format(PublicId.USER, seller) + "/profile"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seller_id").value(PublicId.format(PublicId.USER, seller)))
                .andExpect(jsonPath("$.name").value("Cửa Hàng Thử"))
                .andExpect(jsonPath("$.reputation_score").value(100))
                .andExpect(jsonPath("$.product_count").value(2))
                .andExpect(jsonPath("$.auction_count").value(1))
                .andExpect(jsonPath("$.review_count").value(0))
                .andExpect(jsonPath("$.user_mail").doesNotExist());
    }

    @Test
    @DisplayName("Không phải người bán hoặc mã sai thì 404")
    void notASellerIs404() throws Exception {
        long buyer = user("BUYER");
        mvc.perform(get("/api/v1/sellers/" + PublicId.format(PublicId.USER, buyer) + "/profile")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/sellers/abc/profile")).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("product_list?sellerId= và auction_list?seller_id= chỉ trả hàng của người bán đó")
    void listsFilterBySeller() throws Exception {
        long mine = product(seller, "DIRECT_SALE");
        product(otherSeller, "DIRECT_SALE");
        long myAuction = auction(product(seller, "CONSIGNMENT"), "ACTIVE");
        auction(product(otherSeller, "CONSIGNMENT"), "ACTIVE");

        mvc.perform(get("/api/v1/product/product_list").param("keyword", tag).param("sellerId", PublicId.format(PublicId.USER, seller)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].productId").value(PublicId.format(PublicId.PRODUCT, mine)));
        mvc.perform(get("/api/v1/auction/auction_list").param("keyword", tag).param("seller_id", PublicId.format(PublicId.USER, seller)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].auction_id").value(PublicId.format(PublicId.AUCTION, myAuction)));
        // Chi tiết sản phẩm cho biết người bán để trang chi tiết mở được cửa hàng
        mvc.perform(get("/api/v1/product/" + PublicId.format(PublicId.PRODUCT, mine)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sellerId").value(PublicId.format(PublicId.USER, seller)));
    }
}
