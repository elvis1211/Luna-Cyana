package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;

/** Body của GET /auction/auction_detail/{auctionId} — phía người mua (khớp AuctionDetail trong frontend/src/types/auction.ts). */
public record AuctionDetailResponse(
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("product_id") String productId,
        @JsonProperty("seller_id") String sellerId,
        @JsonProperty("starting_price") BigDecimal startingPrice,
        @JsonProperty("current_price") BigDecimal currentPrice,
        @JsonProperty("bid_increment") BigDecimal bidIncrement,
        @JsonProperty("status") String status,
        @JsonProperty("start_time") Instant startTime,
        @JsonProperty("end_time") Instant endTime,
        @JsonProperty("lot_number") String lotNumber,
        @JsonProperty("auction_name") String auctionName,
        @JsonProperty("vault_location") String vaultLocation,
        @JsonProperty("extended_minutes") int extendedMinutes,
        /** Premium đã được Operations nhận và Auction kiểm tra (v0.8 mục 5.4): hiện nhãn "đã kiểm tra tại kho Luna Cyana" */
        @JsonProperty("warehouse_verified") boolean warehouseVerified,
        @JsonProperty("warehouse_verified_label") String warehouseVerifiedLabel,
        /** Ảnh Operations chụp lúc nhận hàng; ảnh và mô tả của Seller vẫn giữ nguyên */
        @JsonProperty("warehouse_photos") java.util.List<String> warehousePhotos,
        /* PREMIUM: hàng đã về kho Luna Cyana và được kiểm tra; ONLINE: Seller tự giữ hàng */
        @JsonProperty("service_type") String serviceType,
        /** Giá Mua ngay (spot_price, tuỳ chọn, cao hơn Reserve); null khi phiên không có Mua ngay (v0.8 mục 6.5) */
        @JsonProperty("buy_now_price") BigDecimal buyNowPrice,
        /** Người thắng đang chờ người bán bổ sung dữ liệu (số đo đóng gói): chưa tính giờ thanh toán (V64) */
        @JsonProperty("awaiting_seller_data") boolean awaitingSellerData,
        /** Hạn thanh toán của người thắng; null khi phiên chưa có người thắng hoặc đang chờ người bán bổ sung dữ liệu */
        @JsonProperty("payment_due_at") Instant paymentDueAt,
        /** Kết quả lô đã bị huỷ (settlement VOIDED, V66): sản phẩm không còn được bán, cọc người thắng đã hoàn; không thanh toán nữa */
        @JsonProperty("result_voided") boolean resultVoided) {

    public AuctionDetailResponse(String auctionId, String productId, String sellerId, BigDecimal startingPrice, BigDecimal currentPrice,
                                 BigDecimal bidIncrement, String status, Instant startTime, Instant endTime, String lotNumber,
                                 String auctionName, String vaultLocation, int extendedMinutes) {
        this(auctionId, productId, sellerId, startingPrice, currentPrice, bidIncrement, status, startTime, endTime, lotNumber,
                auctionName, vaultLocation, extendedMinutes, false, null, java.util.List.of(), "ONLINE", null, false, null, false);
    }
}
