package com.nexus.backend.inventory.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * Body 201 của POST /product/create_product và 200 của PUT /product/{id}.
 * revisionId chỉ có khi sửa sản phẩm đã APPROVED: bản sửa chờ duyệt, các trường còn lại vẫn là bản đang bán.
 */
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
        String primaryImageUrl,
        String salesChannel,
        String reviewStatus,
        String rejectReason,
        String serialNumber,
        String revisionId) {

    /** Constructor cũ (12 tham số) — giữ để code đang dùng bản cũ vẫn compile. */
    public CreateProductResponse(String productId, String categoryId, String productName, String description,
                                 BigDecimal price, String status, OffsetDateTime createdAt, String inventoryId,
                                 Long warehouseId, String sku, Integer totalQuantity, String primaryImageUrl) {
        this(productId, categoryId, productName, description, price, status, createdAt, inventoryId, warehouseId, sku,
                totalQuantity, primaryImageUrl, null, null, null, null, null);
    }
}
