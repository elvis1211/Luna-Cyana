package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Thông tin một auction dành cho Seller (khớp giao diện SellerAuction trên frontend và API_LIST_FULL.md).
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class SellerAuctionResponse {

    @JsonProperty("auction_id")
    private String auctionId;

    @JsonProperty("product_id")
    private String productId;

    @JsonProperty("product_name")
    private String productName;

    @JsonProperty("category")
    private String category;

    @JsonProperty("brand")
    private String brand;

    @JsonProperty("location")
    private String location;

    @JsonProperty("lot_count")
    private int lotCount;

    @JsonProperty("items")
    private List<SellerAuctionItemResponse> items;

    @JsonProperty("format")
    private String format;

    @JsonProperty("image_url")
    private String imageUrl;

    @JsonProperty("image_urls")
    private List<String> imageUrls;

    @JsonProperty("status")
    private String status;

    @JsonProperty("start_time")
    private OffsetDateTime startTime;

    @JsonProperty("end_time")
    private OffsetDateTime endTime;

    @JsonProperty("created_at")
    private OffsetDateTime createdAt;

    @JsonProperty("current_bid")
    private BigDecimal currentBid;

    @JsonProperty("bid_count")
    private int bidCount;

    @JsonProperty("bidder_count")
    private int bidderCount;

    @JsonProperty("estimate_low")
    private BigDecimal estimateLow;

    @JsonProperty("estimate_high")
    private BigDecimal estimateHigh;

    @JsonProperty("starting_price")
    private BigDecimal startingPrice;

    @JsonProperty("bid_increment")
    private BigDecimal bidIncrement;

    @JsonProperty("buy_now_price")
    private BigDecimal buyNowPrice;

    @JsonProperty("extended_bidding")
    private boolean extendedBidding;

    @JsonProperty("reserve_price")
    private BigDecimal reservePrice;

    @JsonProperty("description")
    private String description;

    @JsonProperty("bid_history")
    private List<SellerAuctionBidRecordResponse> bidHistory;

    @JsonProperty("pre_registered")
    private int preRegistered;

    @JsonProperty("hammer_price")
    private BigDecimal hammerPrice;

    @JsonProperty("settlement_status")
    private String settlementStatus;

    @JsonProperty("winner_id")
    private Long winnerId;

    /** Người thắng đang chờ người bán bổ sung số đo đóng gói: hạn thanh toán chưa bắt đầu tính */
    @JsonProperty("awaiting_seller_data")
    private boolean awaitingSellerData;

    /** Hạn thanh toán thật của người thắng (null khi chưa có người thắng hoặc đang chờ người bán bổ sung) */
    @JsonProperty("payment_due_at")
    private java.time.OffsetDateTime paymentDueAt;

    @JsonProperty("reject_reason")
    private String rejectReason;

    @JsonProperty("cancel_reason")
    private String cancelReason;

    @JsonProperty("cancel_evidence")
    private List<String> cancelEvidence;

    @JsonProperty("cancelled_at")
    private OffsetDateTime cancelledAt;

    /** PREMIUM: hàng ký gửi đã về kho Luna Cyana và được kiểm tra; ONLINE: Seller tự giữ hàng */
    @JsonProperty("service_type")
    private String serviceType;
}
