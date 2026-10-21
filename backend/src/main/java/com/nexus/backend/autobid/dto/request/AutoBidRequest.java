package com.nexus.backend.autobid.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;

/** Body của PUT /api/v1/auto-bids/{auction_id}. */
public record AutoBidRequest(
        @JsonProperty("max_bid_amount")
        @NotNull(message = "Invalid data")
        @Positive(message = "Invalid data")
        @DecimalMax(value = "9999999999999999.99", message = "Invalid data")   // vừa khít NUMERIC(18,2)
        BigDecimal maxBidAmount,

        @JsonProperty("bid_increment")
        @NotNull(message = "Invalid data")
        @Positive(message = "Invalid data")
        @DecimalMax(value = "9999999999999999.99", message = "Invalid data")
        BigDecimal bidIncrement) {
}
