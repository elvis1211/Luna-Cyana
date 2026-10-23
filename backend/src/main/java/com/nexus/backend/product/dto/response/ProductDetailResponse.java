package com.nexus.backend.product.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Body của GET /product/{productId} (khớp ProductDetail trong frontend/src/types/product.ts — key camelCase). */
public record ProductDetailResponse(
        @JsonProperty("productId") String productId,
        @JsonProperty("categoryId") String categoryId,
        @JsonProperty("discountId") String discountId,
        @JsonProperty("productName") String productName,
        @JsonProperty("description") String description,
        @JsonProperty("price") BigDecimal price,
        @JsonProperty("currency") String currency,
        @JsonProperty("categoryName") String categoryName,
        @JsonProperty("status") String status,
        @JsonProperty("createdAt") Instant createdAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("brand") String brand,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("conditionNote") String conditionNote,
        @JsonProperty("images") List<Image> images) {

    /** Ảnh lưu trữ của lot; ảnh đầu tiên là ảnh chính. */
    public record Image(
            @JsonProperty("url") String url,
            @JsonProperty("caption") String caption) {
    }
}
