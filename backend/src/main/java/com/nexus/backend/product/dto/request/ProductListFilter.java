package com.nexus.backend.product.dto.request;

import java.math.BigDecimal;

/** categoryId: một mã hoặc nhiều mã cách nhau bằng dấu phẩy (CAT-001,CAT-003) = thuộc một trong các danh mục. */
public record ProductListFilter(String keyword, String categoryId, String status, BigDecimal minPrice,
                                BigDecimal maxPrice, String sortBy, String order, Integer page, Integer size,
                                /* Trang cửa hàng: chỉ sản phẩm của người bán này (USR-007 hoặc 7) */
                                String sellerId) {

    public ProductListFilter(String keyword, String categoryId, String status, BigDecimal minPrice,
                             BigDecimal maxPrice, String sortBy, String order, Integer page, Integer size) {
        this(keyword, categoryId, status, minPrice, maxPrice, sortBy, order, page, size, null);
    }
}
