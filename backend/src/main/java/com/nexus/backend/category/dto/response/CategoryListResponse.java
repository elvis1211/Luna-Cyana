package com.nexus.backend.category.dto.response;

import java.util.List;

/** Body của GET /category/category_list. */
public record CategoryListResponse(
        int page,
        int size,
        long total,
        List<CategoryResponse> items) {
}
