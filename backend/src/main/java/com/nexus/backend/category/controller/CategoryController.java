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

    public CategoryController(CategoryService categoryService) {
        this.categoryService = categoryService;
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
