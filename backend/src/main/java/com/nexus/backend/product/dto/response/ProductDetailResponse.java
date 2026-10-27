package com.nexus.backend.product.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Body của GET /product/{productId} (khớp ProductDetail trong frontend/src/types/product.ts — key camelCase).
 * totalQuantity và hasActiveAuction chỉ có khi người xem là CHỦ sản phẩm (dữ liệu tồn kho của seller);
 * với người khác hai key này không xuất hiện trong JSON.
 */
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
        @JsonProperty("images") List<Image> images,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("totalQuantity") Integer totalQuantity,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("hasActiveAuction") Boolean hasActiveAuction) {

    /** Constructor cũ (13 tham số, không có dữ liệu tồn kho) — giữ để code đang dùng bản cũ vẫn compile. */
    public ProductDetailResponse(String productId, String categoryId, String discountId, String productName,
                                 String description, BigDecimal price, String currency, String categoryName,
                                 String status, Instant createdAt, String brand, String conditionNote,
                                 List<Image> images) {
        this(productId, categoryId, discountId, productName, description, price, currency, categoryName,
                status, createdAt, brand, conditionNote, images, null, null);
    }

    /** Ảnh lưu trữ của lot; ảnh đầu tiên là ảnh chính. */
    public record Image(
            @JsonProperty("url") String url,
            @JsonProperty("caption") String caption) {
    }
}
