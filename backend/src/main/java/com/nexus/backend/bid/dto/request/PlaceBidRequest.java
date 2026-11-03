package com.nexus.backend.bid.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;

/** Body của POST /api/v1/bids/place-bid. */
public record PlaceBidRequest(
        @JsonProperty("auction_id")
        @NotBlank(message = "Invalid input data")
        String auctionId,

        @JsonProperty("bid_amount")
        @NotNull(message = "Invalid input data")
        @Positive(message = "Invalid input data")
        @DecimalMax(value = "9999999999999999.99", message = "Invalid input data")   // vừa khít NUMERIC(18,2)
        BigDecimal bidAmount,

        @JsonProperty("confirm_binding")
        Boolean confirmBinding,

        /** Bắt buộc = true khi bid_amount quá 5 lần giá hiện tại (xem HighBidGuard). */
        @JsonProperty("confirm_high_amount")
        Boolean confirmHighAmount) {
}
