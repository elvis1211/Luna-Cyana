package com.nexus.backend.auction.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * Payload hủy auction từ phía Seller hoặc Admin.
 */
public record CancelAuctionRequest(
        @JsonProperty("reason")
        String reason
) {
}
