package com.nexus.backend.bid.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * Kết quả POST /api/v1/auctions/{auctionId}/buy-now (khớp BuyNowResponse của FE).
 *
 * @param price           giá chốt = giá Mua ngay
 * @param depositApplied  tiền cọc đã khoá, chuyển sang HELD để cấn trừ khi thanh toán
 * @param remainingAmount phần còn phải thanh toán = price - deposit_applied (không âm)
 * @param paymentDueAt    hạn thanh toán = lúc chốt + cửa sổ thanh toán (mặc định 24 giờ), như phiên thắng thường
 */
public record BuyNowResponse(
        @JsonProperty("message") String message,
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("price") BigDecimal price,
        @JsonProperty("deposit_applied") BigDecimal depositApplied,
        @JsonProperty("remaining_amount") BigDecimal remainingAmount,
        @JsonProperty("payment_due_at") Instant paymentDueAt) {
}
