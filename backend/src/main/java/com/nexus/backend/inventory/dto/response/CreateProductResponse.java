package com.nexus.backend.inventory.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** Body 201 của POST /product/create_product. */
public record CreateProductResponse(
        String productId,
        String categoryId,
        String productName,
        String description,
        BigDecimal price,
        String status,
        OffsetDateTime createdAt,
        String inventoryId,
        Long warehouseId,
        String sku,
        Integer totalQuantity,
        String primaryImageUrl) {
}
