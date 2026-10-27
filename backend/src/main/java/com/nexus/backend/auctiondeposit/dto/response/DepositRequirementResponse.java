package com.nexus.backend.auctiondeposit.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

/** Body của GET /deposits/requirement (khớp type DepositRequirement trong frontend/src/types/deposit.ts). */
public record DepositRequirementResponse(
        @JsonProperty("auction_id") String auctionId,
        @JsonProperty("required_amount") BigDecimal requiredAmount,
        @JsonProperty("currency") String currency,
        @JsonProperty("wallet_available_balance") BigDecimal walletAvailableBalance,
        @JsonProperty("is_sufficient") boolean sufficient,
        @JsonProperty("is_registered") boolean registered) {
}
