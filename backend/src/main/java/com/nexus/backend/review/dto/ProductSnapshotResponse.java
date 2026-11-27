package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.util.List;

/** Dữ liệu sản phẩm của một phiên bản (bản đang áp dụng hoặc bản gửi duyệt); khớp ProductSnapshot của FE. */
public record ProductSnapshotResponse(
        @JsonProperty("name") String name,
        @JsonProperty("category") String category,
        @JsonProperty("brand") String brand,
        @JsonProperty("serial") String serial,
        @JsonProperty("quantity") int quantity,
        @JsonProperty("condition") String condition,
        @JsonProperty("description") String description,
        @JsonProperty("image_urls") List<String> imageUrls,
        @JsonProperty("price") BigDecimal price,
        @JsonProperty("shipping_weight_grams") Integer shippingWeightGrams,
        @JsonProperty("shipping_length_cm") Integer shippingLengthCm,
        @JsonProperty("shipping_width_cm") Integer shippingWidthCm,
        @JsonProperty("shipping_height_cm") Integer shippingHeightCm) {
}
