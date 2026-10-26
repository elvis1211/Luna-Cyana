package com.nexus.backend.product.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/** Body 200 của GET /product/{productId}/images (khớp ProductImagesResponse ở frontend). */
public record ProductImagesResponse(
        @JsonProperty("product_id") String productId,
        @JsonProperty("data") List<ProductImageResponse> data) {
}
