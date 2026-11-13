package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.OffsetDateTime;

/** Thông tin hồ sơ hiển thị trong hàng đợi (khớp type ReviewRequestSummary của FE). */
public record ReviewRequestSummaryResponse(
        @JsonProperty("request_id") String requestId,
        @JsonProperty("product_id") String productId,
        @JsonProperty("type") String type,
        @JsonProperty("status") String status,
        @JsonProperty("submission_no") int submissionNo,
        @JsonProperty("product_name") String productName,
        @JsonProperty("category") String category,
        @JsonProperty("inventory_type") String inventoryType,
        @JsonProperty("seller_name") String sellerName,
        @JsonProperty("cover_url") String coverUrl,
        @JsonProperty("submitted_at") OffsetDateTime submittedAt,
        @JsonProperty("sla_due_at") OffsetDateTime slaDueAt) {
}
