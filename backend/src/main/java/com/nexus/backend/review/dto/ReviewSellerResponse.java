package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

/** Người bán kèm điểm uy tín (users.rating) và số sản phẩm đã được duyệt; khớp ReviewSeller của FE. */
public record ReviewSellerResponse(
        @JsonProperty("seller_id") Long sellerId,
        @JsonProperty("name") String name,
        @JsonProperty("reputation_score") BigDecimal reputationScore,
        @JsonProperty("approved_products") long approvedProducts) {
}
