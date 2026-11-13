package com.nexus.backend.review.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.OffsetDateTime;

/** Một lượt gửi trong lịch sử hồ sơ: PENDING (đang chờ), APPROVED, REJECTED; khớp SubmissionRound của FE. */
public record SubmissionRoundResponse(
        @JsonProperty("submission_no") int submissionNo,
        @JsonProperty("submitted_at") OffsetDateTime submittedAt,
        @JsonProperty("result") String result,
        @JsonProperty("reviewed_at") OffsetDateTime reviewedAt,
        @JsonProperty("reviewer_name") String reviewerName,
        @JsonProperty("feedback") String feedback) {
}
