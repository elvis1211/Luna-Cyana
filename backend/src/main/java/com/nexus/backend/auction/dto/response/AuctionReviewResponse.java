package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/** Một phiên trong màn hình kiểm duyệt của Staff (khớp type AuctionReview trong frontend/src/types/staffAuction.ts). */
public record AuctionReviewResponse(
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("product_name") String productName,
        @JsonProperty("category") String category,
        @JsonProperty("brand") String brand,
        @JsonProperty("seller_name") String sellerName,
        @JsonProperty("description") String description,
        @JsonProperty("image_urls") List<String> imageUrls,
        @JsonProperty("starting_price") BigDecimal startingPrice,
        @JsonProperty("buy_now_price") BigDecimal buyNowPrice,
        @JsonProperty("reserve_price") BigDecimal reservePrice,
        @JsonProperty("start_time") OffsetDateTime startTime,
        @JsonProperty("end_time") OffsetDateTime endTime,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        @JsonProperty("submitted_at") OffsetDateTime submittedAt,
        @JsonProperty("status") String status,
        @JsonProperty("reject_reason") String rejectReason,
        @JsonProperty("reviewed_at") OffsetDateTime reviewedAt) {
}
