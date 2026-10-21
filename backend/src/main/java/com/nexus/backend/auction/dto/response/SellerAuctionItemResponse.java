package com.nexus.backend.auction.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

public record SellerAuctionItemResponse(
        @JsonProperty("product_id") String productId,
        @JsonProperty("quantity") int quantity
) {
}
