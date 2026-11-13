package com.nexus.backend.category;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.Filter;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * SCRUM-519 (S-14, BR-CAT-01): 15 danh mục chuẩn trên PostgreSQL local (Flyway V23_1 + V27).
 * Dữ liệu tạo trong test đều rollback (@Transactional).
 */
@SpringBootTest
@Transactional
class StandardCategoriesIntegrationTest {

    /** Spec v0.6 mục 3.1 / V23_1, đúng thứ tự. */
    private static final List<String> STANDARD = List.of(
            "Đồng hồ", "Túi xách hàng hiệu", "Trang sức & đá quý", "Sneakers", "Trading Card",
            "Figure & mô hình", "LEGO sưu tầm", "Đồ cổ", "Tranh nghệ thuật", "Máy ảnh & ống kính",
            "Nhạc cụ", "Điện thoại", "Laptop", "Nước hoa cao cấp", "Xe sưu tầm");

    /** Tên danh mục cũ trước V23_1 (seed cũ và DB dev). */
    private static final List<String> OLD = List.of(
            "Haute Horlogerie", "Haute Horologerie", "High Jewelry", "Fine Art & Sculpture",
            "Post-War & Contemporary Art", "Rare Automobilia", "Rare Luxury Goods", "Imperial Ceramics",
            "Historical Manuscripts");

    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private WebApplicationContext context;
    @Autowired
    @Qualifier("springSecurityFilterChain")
    private Filter security;
    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
    }

    @Test
    @DisplayName("AC-01: category_list?all=true (không đăng nhập) trả đủ 15 danh mục chuẩn theo thứ tự cố định")
    void publicApiReturnsAll15InFixedOrder() throws Exception {
        var result = mvc.perform(get("/api/v1/category/category_list").param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(15))
                .andExpect(jsonPath("$.items.length()").value(15))
                .andReturn();
        String body = result.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        List<String> names = com.jayway.jsonpath.JsonPath.read(body, "$.items[*].categoryName");
        assertEquals(STANDARD, names);
        List<String> statuses = com.jayway.jsonpath.JsonPath.read(body, "$.items[*].status");
        assertTrue(statuses.stream().allMatch("ACTIVE"::equals));
    }

    @Test
    @DisplayName("AC-01: all=true trả toàn bộ danh mục ACTIVE (không giới hạn 15), bỏ danh mục INACTIVE")
    void allReturnsEveryActiveCategoryWithoutLimit() throws Exception {
        jdbc.update("insert into catalog.category (category_name, status) values ('ZQ test active', 'ACTIVE')");
        jdbc.update("insert into catalog.category (category_name, status) values ('ZQ test inactive', 'INACTIVE')");
        mvc.perform(get("/api/v1/category/category_list").param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(16))
                .andExpect(jsonPath("$.items[15].categoryName").value("ZQ test active"));
    }

    @Test
    @DisplayName("category_list không có all vẫn phân trang như cũ")
    void pagedListUnchanged() throws Exception {
        mvc.perform(get("/api/v1/category/category_list").param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(5))
                .andExpect(jsonPath("$.total").value(15))
                .andExpect(jsonPath("$.items.length()").value(5));
    }

    @Test
    @DisplayName("AC-02: DB có đúng 15 danh mục chuẩn, không còn danh mục cũ")
    void databaseHasExactly15StandardCategories() {
        List<String> names = jdbc.queryForList(
                "select category_name from catalog.category order by category_id", String.class);
        assertEquals(STANDARD, names);
        Long old = jdbc.queryForObject(
                "select count(*) from catalog.category where lower(btrim(category_name)) = any (?)",
                Long.class, (Object) OLD.stream().map(String::toLowerCase).toArray(String[]::new));
        assertEquals(0L, old);
    }

    @Test
    @DisplayName("AC-02: mọi sản phẩm thuộc 1 trong 15 danh mục chuẩn")
    void everyProductBelongsToAStandardCategory() {
        Long outside = jdbc.queryForObject("""
                select count(*) from catalog.product p
                where not exists (select 1 from catalog.category c
                                  where c.category_id = p.category_id and c.category_name = any (?))
                """, Long.class, (Object) STANDARD.toArray(String[]::new));
        assertEquals(0L, outside);
    }

    @Test
    @DisplayName("AC-05 (V27): tên danh mục UNIQUE, chèn trùng bị DB từ chối")
    void duplicateNameRejected() {
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update(
                "insert into catalog.category (category_name, status) values ('Đồng hồ', 'ACTIVE')"));
    }

    @Test
    @DisplayName("AC-05: chèn lại 15 danh mục với ON CONFLICT (như seed) không tạo trùng")
    void reseedIsIdempotent() {
        for (String name : STANDARD) {
            jdbc.update("insert into catalog.category (category_name, status) values (?, 'ACTIVE') "
                    + "on conflict (category_name) do nothing", name);
        }
        assertEquals(15L, jdbc.queryForObject("select count(*) from catalog.category", Long.class));
    }

    @Test
    @DisplayName("AC-06: chưa có API tạo/sửa/xoá danh mục (chỉ GET) => Seller không tạo được danh mục")
    void noWriteEndpointForCategories() {
        Set<RequestMethod> readOnly = Set.of(RequestMethod.GET, RequestMethod.HEAD, RequestMethod.OPTIONS);
        handlerMapping.getHandlerMethods().forEach((info, method) -> {
            boolean categoryPath = info.getPatternValues().stream().anyMatch(p -> p.startsWith("/api/v1/category"))
                    || method.getBeanType().getPackageName().startsWith("com.nexus.backend.category");
            if (categoryPath) {
                Set<RequestMethod> methods = info.getMethodsCondition().getMethods();
                assertTrue(!methods.isEmpty() && readOnly.containsAll(methods),
                        "Có API ghi danh mục " + info + ": phải chỉ cho ADMIN (BR-CAT-01) và thêm test 403 cho Seller");
            }
        });
    }
}
