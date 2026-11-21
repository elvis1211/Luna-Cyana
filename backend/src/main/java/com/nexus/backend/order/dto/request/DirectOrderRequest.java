package com.nexus.backend.order.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

/**
 * Body của POST /api/v1/orders (đặt mua giá cố định). Một sản phẩm, một Seller, không voucher (OPEN-04).
 *
 * @param paymentMethod VNPAY hoặc COD
 * @param expectedTotal tổng Buyer đã thấy ở bước báo giá (hàng + phí ship); lệch thì 409 để Buyer xem lại
 */
public record DirectOrderRequest(
        @JsonProperty("product_id") @NotBlank String productId,
        @JsonProperty("quantity") @NotNull @Min(1) @Max(100) Integer quantity,
        @JsonProperty("address") @NotNull @Valid Address address,
        @JsonProperty("payment_method") @NotBlank String paymentMethod,
        @JsonProperty("expected_total") @NotNull @DecimalMin("0") @Digits(integer = 16, fraction = 2) BigDecimal expectedTotal) {
}
