package com.nexus.backend.category.service;

import com.nexus.backend.common.exception.ApiException;
import java.util.List;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Thương hiệu / xuất xứ theo danh mục (bảng catalog.category_brand, V50): Seller chọn 1 trong các lựa chọn của danh mục
 * hoặc "Khác", không nhập tự do. Bắt buộc chọn (đổi so với v0.8 mục 3 / BR-INV-07 ghi Brand tuỳ chọn): hàng không có
 * hãng hoặc hãng ngoài danh sách thì chọn "Khác".
 */
@Service
public class CategoryBrandService {

    private final JdbcTemplate jdbc;
    private final String otherLabel;

    public CategoryBrandService(JdbcTemplate jdbc, @Value("${app.catalog.brand-other-label:Khác}") String otherLabel) {
        this.jdbc = jdbc;
        this.otherLabel = otherLabel;
    }

    public String otherLabel() {
        return otherLabel;
    }

    /** Các lựa chọn của danh mục theo thứ tự hiển thị (không gồm "Khác") */
    public List<String> brands(long categoryId) {
        return jdbc.queryForList("select brand_name from catalog.category_brand where category_id = ? order by display_order, brand_name",
                String.class, categoryId);
    }

    /**
     * Chuẩn hoá thương hiệu Seller gửi lên: trống → 400 (bắt buộc chọn); khớp (không phân biệt hoa thường) một lựa chọn của danh mục
     * hoặc "Khác" → đúng chữ chuẩn. Giữ nguyên giá trị cũ của sản phẩm (nhập tự do trước khi có danh sách) để sửa
     * các trường khác không bị chặn. Ngoài ra → 400.
     */
    public String normalize(long categoryId, String requested, String current) {
        String value = requested == null ? null : requested.trim();
        if (value == null || value.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "productBranch is required");
        }
        if (value.equalsIgnoreCase(otherLabel)) {
            return otherLabel;
        }
        String key = value.toLowerCase(Locale.ROOT);
        for (String brand : brands(categoryId)) {
            if (brand.toLowerCase(Locale.ROOT).equals(key)) {
                return brand;
            }
        }
        if (current != null && current.equals(value)) {
            return current;
        }
        throw new ApiException(HttpStatus.BAD_REQUEST, "productBranch must be one of the category brands or '" + otherLabel + "'");
    }
}
