package com.nexus.backend.auction.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Payload tạo auction từ phía Seller (tương thích cả frontend payload và API_LIST_FULL.md).
 */
public record CreateAuctionRequest(
        @JsonProperty("product_id")
        @JsonAlias({"productId", "product_id"})
        String productId,

        @JsonProperty("category")
        String category,

        @JsonProperty("brand")
        String brand,

        @JsonProperty("location")
        String location,

        @JsonProperty("lot_count")
        @JsonAlias({"lotCount", "lot_count"})
        Integer lotCount,

        @JsonProperty("items")
        List<AuctionItemPayload> items,

        @JsonProperty("format")
        String format,

        @JsonProperty("image_url")
        @JsonAlias({"imageUrl", "image_url"})
        String imageUrl,

        @JsonProperty("start_time")
        @JsonAlias({"startTime", "start_time"})
        OffsetDateTime startTime,

        @JsonProperty("end_time")
        @JsonAlias({"endTime", "end_time"})
        OffsetDateTime endTime,

        @JsonProperty("buy_now_price")
        @JsonAlias({"buyNowPrice", "buy_now_price", "spotPrice", "spot_price"})
        BigDecimal buyNowPrice,

        @JsonProperty("reserve_price")
        @JsonAlias({"reservePrice", "reserve_price"})
        BigDecimal reservePrice,

        @JsonProperty("extended_bidding")
        @JsonAlias({"extendedBidding", "extended_bidding"})
        Boolean extendedBidding,

        @JsonProperty("description")
        String description,

        @JsonProperty("status")
        String status
) {
    public record AuctionItemPayload(
            @JsonProperty("product_id")
            @JsonAlias({"productId", "product_id"})
            String productId,

            @JsonProperty("quantity")
            Integer quantity
    ) {}
}
