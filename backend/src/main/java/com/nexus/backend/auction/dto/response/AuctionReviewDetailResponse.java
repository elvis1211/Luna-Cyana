package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Chi tiết một phiên cho Staff: toàn bộ trường của AuctionReviewResponse (giữ nguyên tên) cộng bước giá, tiền cọc và tóm tắt seller.
 * Chỉ dùng cho endpoint chi tiết để danh sách không phải truy vấn thêm cho từng dòng.
 */
public record AuctionReviewDetailResponse(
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
        @JsonProperty("reviewed_at") OffsetDateTime reviewedAt,
        @JsonProperty("bid_increment") BigDecimal bidIncrement,
        @JsonProperty("bid_increment_percent") BigDecimal bidIncrementPercent,
        @JsonProperty("required_deposit") BigDecimal requiredDeposit,
        @JsonProperty("seller") SellerSummary seller) {

    /** Hồ sơ seller; rating_score null khi seller chưa có đánh giá nào (rating_count = 0). */
    public record SellerSummary(
            @JsonProperty("seller_id") String sellerId,
            @JsonProperty("name") String name,
            @JsonProperty("rating_score") BigDecimal ratingScore,
            @JsonProperty("rating_count") int ratingCount,
            @JsonProperty("total_auctions") long totalAuctions,
            @JsonProperty("cancelled_auctions") long cancelledAuctions) {
    }
}
