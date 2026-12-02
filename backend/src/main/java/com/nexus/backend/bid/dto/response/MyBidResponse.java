package com.nexus.backend.bid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;

/** Một dòng của GET /bids/me (khớp type MyBid trong frontend/src/types/bid.ts). */
public record MyBidResponse(
        @JsonProperty("bid_id") String bidId,
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("product_id") String productId,
        @JsonProperty("product_name") String productName,
        @JsonProperty("image_url") String imageUrl,
        @JsonProperty("my_bid_amount") BigDecimal myBidAmount,
        @JsonProperty("current_price") BigDecimal currentPrice,
        @JsonProperty("bid_increment") BigDecimal bidIncrement,
        @JsonProperty("start_price") BigDecimal startPrice,
        @JsonProperty("status") String status,
        @JsonProperty("end_time") Instant endTime,
        @JsonProperty("extended_bidding") boolean extendedBidding,
        @JsonProperty("hammer_price") BigDecimal hammerPrice,
        @JsonProperty("deposit") Deposit deposit,
        @JsonProperty("auto_bid") AutoBidInfo autoBid,
        /** Lô thắng đang chờ người bán bổ sung số đo đóng gói: hạn thanh toán chưa bắt đầu tính */
        @JsonProperty("awaiting_seller_data") boolean awaitingSellerData,
        /** Hạn thanh toán thật của lô thắng (tính từ lúc đồng hồ thanh toán chạy); null khi chưa thắng hoặc đang chờ người bán */
        @JsonProperty("payment_due_at") Instant paymentDueAt,
        /** Lô thắng đã thanh toán xong (settlement_status = COMPLETED): không còn hiện "Thanh toán" */
        @JsonProperty("paid") boolean paid,
        /** Kết quả lô thắng đã bị huỷ (settlement_status = VOIDED), cọc đã hoàn: không thanh toán nữa */
        @JsonProperty("result_voided") boolean resultVoided) {

    public record Deposit(
            @JsonProperty("required_amount") BigDecimal requiredAmount,
            @JsonProperty("status") String status) {
    }

    public record AutoBidInfo(
            @JsonProperty("is_active") boolean active,
            @JsonProperty("max_bid_amount") BigDecimal maxBidAmount,
            @JsonProperty("bid_increment") BigDecimal bidIncrement) {
    }
}
