package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.OffsetDateTime;
import java.util.List;

/** GET /staff/review/requests/{id} và kết quả approve/reject; khớp ReviewRequestDetail của FE (summary nằm phẳng). */
public record ReviewRequestDetailResponse(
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
        @JsonProperty("sla_due_at") OffsetDateTime slaDueAt,
        @JsonProperty("product") ProductSnapshotResponse product,
        @JsonProperty("current_version") ProductSnapshotResponse currentVersion,
        @JsonProperty("changed_fields") List<String> changedFields,
        @JsonProperty("locked_criteria") List<String> lockedCriteria,
        @JsonProperty("reject_reason") String rejectReason,
        @JsonProperty("reviewed_at") OffsetDateTime reviewedAt,
        @JsonProperty("seller") ReviewSellerResponse seller,
        @JsonProperty("history") List<SubmissionRoundResponse> history,
        @JsonProperty("task") ReviewTaskViewResponse task) {
}
