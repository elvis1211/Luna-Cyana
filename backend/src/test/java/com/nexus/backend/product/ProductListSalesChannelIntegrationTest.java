package com.nexus.backend.product;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.product.enums.ReviewStatus;
import jakarta.servlet.Filter;
import java.util.HashSet;
import java.util.Set;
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

/** GET /product/product_list: trang Mua ngay chỉ có hàng bán thẳng đã duyệt (APPROVED + DIRECT_SALE). */
@SpringBootTest
@Transactional
class ProductListSalesChannelIntegrationTest {
    private static final String PRODUCT_LIST = "/api/v1/product/product_list";

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private WebApplicationContext context;

    @Autowired
    @Qualifier("springSecurityFilterChain")
    private Filter security;

    private MockMvc mvc;
    private long seller;
    private long warehouse;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        String name = "channel-owner-" + UUID.randomUUID();
        seller = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail) values (?, 'test', ?) returning user_id",
                Long.class, name, name + "@example.test");
        warehouse = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values ('Channel list test', 'Test') returning warehouse_id",
                Long.class);
    }

    @Test
    @DisplayName("Mỗi kênh x mỗi trạng thái duyệt: chỉ APPROVED + DIRECT_SALE hiện ở Mua ngay")
    void onlyApprovedDirectSaleIsListed() throws Exception {
        String name = "channel-list-" + UUID.randomUUID();
        Set<String> expected = new HashSet<>();
        for (String channel : new String[] {"DIRECT_SALE", "CONSIGNMENT", null}) {
            for (ReviewStatus review : ReviewStatus.values()) {
                long id = createProduct(name + "-" + channel + "-" + review, review, channel);
                boolean visible = review == ReviewStatus.APPROVED && "DIRECT_SALE".equals(channel);
                if (visible) {
                    expected.add(PublicId.format(PublicId.PRODUCT, id));
                }
            }
        }
        org.junit.jupiter.api.Assertions.assertEquals(1, expected.size());
        mvc.perform(get(PRODUCT_LIST).param("keyword", name).param("size", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[?(@.productId=='" + first(expected) + "')]").exists());
    }

    @Test
    @DisplayName("Hàng ký gửi đã duyệt không hiện ở Mua ngay dù APPROVED")
    void approvedConsignmentIsHidden() throws Exception {
        String name = "consignment-hidden-" + UUID.randomUUID();
        createProduct(name, ReviewStatus.APPROVED, "CONSIGNMENT");
        mvc.perform(get(PRODUCT_LIST).param("keyword", name))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    @DisplayName("Mua ngay không công khai sản phẩm DRAFT/INACTIVE dù đã duyệt và là DIRECT_SALE")
    void inactiveAndDraftProductsAreNotForSale() throws Exception {
        String name = "not-active-" + UUID.randomUUID();
        for (String state : new String[]{"DRAFT", "INACTIVE"}) {
            long id = createProduct(name + state, ReviewStatus.APPROVED, "DIRECT_SALE");
            jdbc.update("update catalog.product set status=? where product_id=?", state, id);
        }
        mvc.perform(get(PRODUCT_LIST).param("keyword", name)).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));
        mvc.perform(get(PRODUCT_LIST).param("keyword", name).param("status", "INACTIVE")).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));
    }

    @Test
    @DisplayName("Tham số cũ keyword, page, size vẫn dùng được")
    void legacyParametersStillWork() throws Exception {
        String name = "legacy-params-" + UUID.randomUUID();
        createProduct(name + "-a", ReviewStatus.APPROVED, "DIRECT_SALE");
        createProduct(name + "-b", ReviewStatus.APPROVED, "DIRECT_SALE");
        mvc.perform(get(PRODUCT_LIST).param("keyword", name).param("page", "2").param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items.length()").value(1));
    }

    @Test
    @DisplayName("categoryId nhận nhiều mã cách nhau dấu phẩy: hiện sản phẩm thuộc bất kỳ danh mục nào đã chọn")
    void filtersBySeveralCategories() throws Exception {
        String name = "multi-cat-" + UUID.randomUUID();
        java.util.List<Long> cats = jdbc.queryForList("select category_id from catalog.category order by category_id limit 3", Long.class);
        org.junit.jupiter.api.Assumptions.assumeTrue(cats.size() == 3, "cần ít nhất 3 danh mục");
        for (long cat : cats) {
            long id = createProduct(name + "-" + cat, ReviewStatus.APPROVED, "DIRECT_SALE");
            jdbc.update("update catalog.product set category_id=? where product_id=?", cat, id);
        }
        String two = PublicId.format(PublicId.CATEGORY, cats.get(0)) + "," + PublicId.format(PublicId.CATEGORY, cats.get(2));
        mvc.perform(get(PRODUCT_LIST).param("keyword", name).param("categoryId", two))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items[?(@.categoryId=='" + PublicId.format(PublicId.CATEGORY, cats.get(1)) + "')]").doesNotExist());
        mvc.perform(get(PRODUCT_LIST).param("keyword", name).param("categoryId", PublicId.format(PublicId.CATEGORY, cats.get(1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));
        mvc.perform(get(PRODUCT_LIST).param("keyword", name))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3));
        mvc.perform(get(PRODUCT_LIST).param("categoryId", "CAT-001,abc"))
                .andExpect(status().isBadRequest());
    }

    private static String first(Set<String> ids) {
        return ids.iterator().next();
    }

    /** Sản phẩm còn 1 món trong kho (danh sách Mua trên sàn chỉ hiện hàng còn) */
    private long createProduct(String name, ReviewStatus reviewStatus, String salesChannel) {
        long id = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                select min(category_id), ?, 1000, 'ACTIVE', ?, ? from catalog.category
                returning product_id
                """, Long.class, name, reviewStatus.name(), salesChannel);
        jdbc.update("""
                insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity)
                values (?, ?, ?, 1)""", seller, warehouse, id);
        return id;
    }

    @Test
    @DisplayName("Hết hàng thì không hiện ở Mua trên sàn; còn hàng thì trả số còn mua được (trừ phần đang giữ cho đơn)")
    void outOfStockIsHiddenAndStockIsReported() throws Exception {
        String name = "stock-" + UUID.randomUUID();
        long inStock = createProduct(name + "-in", ReviewStatus.APPROVED, "DIRECT_SALE");
        long soldOut = createProduct(name + "-out", ReviewStatus.APPROVED, "DIRECT_SALE");
        jdbc.update("update catalog.inventory set total_quantity = 5, reserved_quantity = 2 where product_id = ?", inStock);
        jdbc.update("update catalog.inventory set total_quantity = 3, reserved_quantity = 1, unavailable_quantity = 2 where product_id = ?", soldOut);
        mvc.perform(get(PRODUCT_LIST).param("keyword", name))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].productId").value(PublicId.format(PublicId.PRODUCT, inStock)))
                .andExpect(jsonPath("$.items[0].stockQuantity").value(3));
        // Chi tiết vẫn mở được (vd. từ đơn cũ) và cho biết đã hết
        mvc.perform(get("/api/v1/product/" + PublicId.format(PublicId.PRODUCT, soldOut)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stockQuantity").value(0));
    }
}
