package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * Thống kê các Auction của Seller (Total auctions, Live now, Upcoming, Drafts...)
 * Khớp type SellerAuctionSummary trong frontend/src/types/sellerAuction.ts.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SellerAuctionSummaryResponse(
        @JsonProperty("total") long total,
        @JsonProperty("live") long live,
        @JsonProperty("upcoming") long upcoming,
        @JsonProperty("draft") long draft,
        @JsonProperty("ended") long ended,
        @JsonProperty("cancelled") long cancelled,
        @JsonProperty("new_this_month") long newThisMonth,
        @JsonProperty("highest_live_bid") BigDecimal highestLiveBid,
        @JsonProperty("next_open_time") OffsetDateTime nextOpenTime,
        // Các trường bổ sung hỗ trợ endpoint /auction_tabs
        @JsonProperty("live_now") long liveNow,
        @JsonProperty("ending_soon") long endingSoon,
        @JsonProperty("most_popular") long mostPopular,
        @JsonProperty("pending_review") long pendingReview,
        @JsonProperty("rejected") long rejected
) {
}
