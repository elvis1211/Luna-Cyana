package com.nexus.backend.product.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Một ảnh của sản phẩm (khớp type ProductImage trong frontend/src/types/product.ts). */
public record ProductImageResponse(
        /** Id số dưới dạng chuỗi (FE khai báo image_id: string). */
        @JsonProperty("image_id") String imageId,
        @JsonProperty("product_id") String productId,
        @JsonProperty("image_url") String imageUrl,
        @JsonProperty("is_primary") boolean isPrimary,
        @JsonProperty("display_order") int displayOrder) {
}
