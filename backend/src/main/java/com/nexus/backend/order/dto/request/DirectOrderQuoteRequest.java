package com.nexus.backend.order.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/** Body của POST /api/v1/orders/quote: báo giá trước khi đặt mua giá cố định. */
public record DirectOrderQuoteRequest(
        @JsonProperty("product_id") @NotBlank String productId,
        @JsonProperty("quantity") @NotNull @Min(1) @Max(100) Integer quantity,
        @JsonProperty("address") @NotNull @Valid Address address) {
}
