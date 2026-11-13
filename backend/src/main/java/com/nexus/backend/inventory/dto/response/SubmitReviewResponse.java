package com.nexus.backend.inventory.dto.response;

import java.time.OffsetDateTime;

/** Body 200 của POST /product/{productId}/submit-review. */
public record SubmitReviewResponse(
        String productId,
        String reviewStatus,
        OffsetDateTime submittedAt,
        /** Mã công khai của task REVIEW vừa mở, vd TSK-007. */
        String taskId) {
}
