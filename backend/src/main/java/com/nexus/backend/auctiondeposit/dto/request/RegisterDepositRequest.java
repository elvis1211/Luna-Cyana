package com.nexus.backend.auctiondeposit.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

/** Body của POST /api/v1/deposits/register. */
public record RegisterDepositRequest(
        @JsonProperty("auction_id")
        @NotBlank(message = "Invalid input data")
        String auctionId) {
}
