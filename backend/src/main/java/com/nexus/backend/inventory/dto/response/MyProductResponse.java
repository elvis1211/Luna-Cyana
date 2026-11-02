package com.nexus.backend.inventory.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** Một dòng của GET /product/my_products (khớp type MyProduct trong frontend/src/types/product.ts). */
public record MyProductResponse(
        /** Id số dưới dạng chuỗi (FE khai báo product_id: string). */
        @JsonProperty("product_id") String productId,
        @JsonProperty("product_name") String productName,
        @JsonProperty("category_name") String categoryName,
        @JsonProperty("price") BigDecimal price,
        @JsonProperty("primary_image_url") String primaryImageUrl,
        @JsonProperty("status") String status,
        @JsonProperty("has_active_auction") boolean hasActiveAuction,
        @JsonProperty("created_at") OffsetDateTime createdAt) {
}
