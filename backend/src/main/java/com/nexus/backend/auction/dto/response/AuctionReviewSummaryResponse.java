package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Số liệu dashboard Staff/Admin: đang chờ duyệt và kết quả duyệt trong hôm nay. */
public record AuctionReviewSummaryResponse(
        @JsonProperty("pending_review") long pendingReview,
        @JsonProperty("approved_today") long approvedToday,
        @JsonProperty("rejected_today") long rejectedToday) {
}
