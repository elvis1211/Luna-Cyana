package com.nexus.backend.category;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.nexus.backend.category.service.CategoryBrandService;
import com.nexus.backend.common.exception.ApiException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** Thương hiệu theo danh mục (V50): chỉ chọn trong danh sách hoặc "Khác", không nhập tự do. */
@SpringBootTest
@Transactional
class CategoryBrandServiceIntegrationTest {

    @Autowired CategoryBrandService brands;
    @Autowired JdbcTemplate jdbc;

    private long category(String name) {
        return jdbc.queryForObject("select category_id from catalog.category where category_name = ?", Long.class, name);
    }

    @Test
    void everyActiveCategoryHasFiveOptions() {
        List<Long> ids = jdbc.queryForList("select category_id from catalog.category where status = 'ACTIVE'", Long.class);
        for (long id : ids) {
            assertEquals(5, brands.brands(id).size(), "category " + id);
        }
        assertEquals(List.of("Rolex", "Patek Philippe", "Audemars Piguet", "Omega", "Seiko"), brands.brands(category("Đồng hồ")));
    }

    @Test
    void normalizeAcceptsListedBrandOrOtherAndRejectsBlankOrFreeText() {
        long watch = category("Đồng hồ");
        assertEquals("Rolex", brands.normalize(watch, " rolex ", null));
        assertEquals("Khác", brands.normalize(watch, "khác", null));
        assertThrows(ApiException.class, () -> brands.normalize(watch, "  ", null)); // bắt buộc chọn
        assertThrows(ApiException.class, () -> brands.normalize(watch, null, null));
        assertThrows(ApiException.class, () -> brands.normalize(watch, "Hermès", null)); // hãng của danh mục khác
        assertThrows(ApiException.class, () -> brands.normalize(watch, "Tự nhập", null));
        // Sản phẩm cũ đã nhập tự do: sửa mà giữ nguyên thì vẫn lưu được
        assertEquals("Nexus Brand", brands.normalize(watch, "Nexus Brand", "Nexus Brand"));
    }
}
