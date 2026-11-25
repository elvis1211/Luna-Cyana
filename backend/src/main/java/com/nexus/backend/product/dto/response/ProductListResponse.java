package com.nexus.backend.product.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record ProductListResponse(int page, int size, long total, List<Item> items) {
    public record Item(String productId, String categoryId, String discountId, String productName,
                       String description, BigDecimal price, String currency, String status,
                       Instant createdAt, String imageUrl,
                       /* Số còn mua được (danh sách Mua trên sàn chỉ có sản phẩm còn hàng) */
                       Long stockQuantity) {
    }
}
