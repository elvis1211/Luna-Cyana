package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;

/** Một lot trên lưới Live Auctions (khớp LiveAuctionItem trong frontend/src/types/liveAuction.ts). */
public record AuctionListItemResponse(
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("product_id") String productId,
        @JsonProperty("lot_number") String lotNumber,
        @JsonProperty("product_name") String productName,
        @JsonProperty("category_id") String categoryId,
        @JsonProperty("category_name") String categoryName,
        @JsonProperty("image_url") String imageUrl,
        @JsonProperty("condition") String condition,
        @JsonProperty("status") String status,
        @JsonProperty("current_price") BigDecimal currentPrice,
        @JsonProperty("starting_price") BigDecimal startingPrice,
        @JsonProperty("start_time") Instant startTime,
        @JsonProperty("end_time") Instant endTime,
        @JsonProperty("bid_count") long bidCount,
        @JsonProperty("extended_minutes") int extendedMinutes,
        @JsonProperty("estimate_low") BigDecimal estimateLow,
        @JsonProperty("estimate_high") BigDecimal estimateHigh,
        @JsonProperty("pre_registrations") long preRegistrations,
        @JsonProperty("hammer_price") BigDecimal hammerPrice,
        @JsonProperty("is_watchlisted") boolean isWatchlisted,
        /* PREMIUM: hàng đã về kho Luna Cyana và được kiểm tra; ONLINE: Seller tự giữ hàng */
        @JsonProperty("service_type") String serviceType) {

    /** Bản sao với cờ "đang theo dõi" của người xem */
    public AuctionListItemResponse withWatchlisted(boolean watched) {
        return watched == isWatchlisted ? this : new AuctionListItemResponse(auctionId, productId, lotNumber, productName,
                categoryId, categoryName, imageUrl, condition, status, currentPrice, startingPrice, startTime, endTime,
                bidCount, extendedMinutes, estimateLow, estimateHigh, preRegistrations, hammerPrice, watched, serviceType);
    }
}
