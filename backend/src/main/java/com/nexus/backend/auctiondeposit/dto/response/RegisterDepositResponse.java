package com.nexus.backend.auctiondeposit.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

/** Body của POST /deposits/register (khớp type RegisterDepositResponse trong frontend/src/types/deposit.ts). */
public record RegisterDepositResponse(
        @JsonProperty("message") String message,
        @JsonProperty("deposit_id") String depositId,
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("required_amount") BigDecimal requiredAmount,
        @JsonProperty("currency") String currency,
        @JsonProperty("status") String status,
        @JsonProperty("wallet") WalletSnapshot wallet) {

    public record WalletSnapshot(
            @JsonProperty("balance") BigDecimal balance,
            @JsonProperty("held_balance") BigDecimal heldBalance) {
    }
}
