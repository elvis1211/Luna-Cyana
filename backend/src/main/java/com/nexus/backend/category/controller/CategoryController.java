package com.nexus.backend.category.controller;

import com.nexus.backend.category.dto.response.CategoryListResponse;
import com.nexus.backend.category.service.CategoryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/category — đường dẫn theo API_LIST_FULL.md. */
@RestController
@RequestMapping("/api/v1/category")
@Tag(name = "Category", description = "Danh mục sản phẩm")
public class CategoryController {

    private final CategoryService categoryService;
    private final com.nexus.backend.category.service.CategoryBrandService categoryBrands;

    public CategoryController(CategoryService categoryService, com.nexus.backend.category.service.CategoryBrandService categoryBrands) {
        this.categoryService = categoryService;
        this.categoryBrands = categoryBrands;
    }

    @Operation(summary = "Lựa chọn thương hiệu / xuất xứ của danh mục cho form đăng sản phẩm (không cần đăng nhập)",
            description = "brands: các lựa chọn theo thứ tự hiển thị; otherLabel: lựa chọn cho hàng ngoài danh sách. Seller không nhập tự do.")
    @GetMapping("/{categoryId}/brands")
    public java.util.Map<String, Object> brands(@org.springframework.web.bind.annotation.PathVariable String categoryId) {
        Long id = com.nexus.backend.common.util.PublicId.parse(com.nexus.backend.common.util.PublicId.CATEGORY, categoryId);
        if (id == null || id < 1) {
            throw new com.nexus.backend.common.exception.ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "Invalid categoryId");
        }
        return java.util.Map.of("categoryId", categoryId, "brands", categoryBrands.brands(id), "otherLabel", categoryBrands.otherLabel());
    }

    @Operation(summary = "Danh sách danh mục: tìm/lọc/sắp xếp/phân trang (không cần đăng nhập)",
            description = "Dùng cho dropdown All Categories (Act-03 lọc lot theo thể loại). keyword: tên hoặc mô tả. "
                    + "Không lọc hoặc sắp xếp: danh mục ACTIVE theo thứ tự chuẩn. "
                    + "Khi lọc: status=ACTIVE|INACTIVE, sortBy=categoryName (mặc định) | categoryId, order=asc | desc. "
                    + "all=true: trả toàn bộ danh mục đang dùng (ACTIVE), không phân trang, thứ tự cố định theo "
                    + "categoryId tăng dần (đúng thứ tự 15 danh mục chuẩn); bỏ qua các tham số còn lại.")
    @GetMapping("/category_list")
    public CategoryListResponse list(@RequestParam(defaultValue = "false") boolean all,
                                     @RequestParam(required = false) String keyword,
                                     @RequestParam(required = false) String status,
                                     @RequestParam(required = false) String sortBy,
                                     @RequestParam(required = false) String order,
                                     @RequestParam(defaultValue = "1") int page,
                                     @RequestParam(defaultValue = "20") int size) {
        if (all) {
            return categoryService.listAllActiveCategories();
        }
        return categoryService.listCategories(keyword, status, sortBy, order, page, size);
    }
}
