package com.nexus.backend.auction.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Payload cập nhật auction từ phía Seller (khi auction còn ở trạng thái DRAFT hoặc SCHEDULED).
 */
public record UpdateAuctionRequest(
        @JsonProperty("product_id")
        @JsonAlias({"productId", "product_id"})
        String productId,

        @JsonProperty("title")
        String title,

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
        List<CreateAuctionRequest.AuctionItemPayload> items,

        @JsonProperty("format")
        String format,

        @JsonProperty("image_url")
        @JsonAlias({"imageUrl", "image_url"})
        String imageUrl,

        @JsonProperty("starting_price")
        @JsonAlias({"startingPrice", "starting_price", "start_price", "startPrice"})
        BigDecimal startingPrice,

        @JsonProperty("bid_increment")
        @JsonAlias({"bidIncrement", "bid_increment"})
        BigDecimal bidIncrement,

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
}
