package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.OffsetDateTime;
import java.util.List;

/** Một hồ sơ mà chính staff đang đăng nhập đã quyết định (GET /staff/review/history); khớp ReviewHistoryItem của FE. */
public record ReviewHistoryItemResponse(
        @JsonProperty("request_id") String requestId,
        @JsonProperty("task_id") String taskId,
        @JsonProperty("product_id") String productId,
        @JsonProperty("product_name") String productName,
        @JsonProperty("product_subtitle") String productSubtitle,
        @JsonProperty("cover_url") String coverUrl,
        @JsonProperty("type") String type,
        @JsonProperty("inventory_type") String inventoryType,
        @JsonProperty("changed_fields") List<String> changedFields,
        @JsonProperty("seller_id") Long sellerId,
        @JsonProperty("seller_name") String sellerName,
        @JsonProperty("result") String result,
        @JsonProperty("reject_reason") String rejectReason,
        @JsonProperty("decided_at") OffsetDateTime decidedAt) {
}
