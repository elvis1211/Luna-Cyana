package com.nexus.backend.inventory.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** Body của PUT /api/v1/product/{productId} — seller sửa sản phẩm trong inventory của mình. */
public record UpdateProductRequest(
        @NotBlank(message = "categoryId is required")
        @Size(max = 30, message = "categoryId is too long")
        String categoryId,

        @NotBlank(message = "productName is required")
        @Size(max = 255, message = "productName must be at most 255 characters")
        String productName,

        @Size(max = 50, message = "productCondition must be at most 50 characters")
        String productCondition,

        @Size(max = 100, message = "productBranch must be at most 100 characters")
        String productBranch,

        /** Độ dài kiểm tra ở service, sau khi đã bỏ khoảng trắng hai đầu. */
        String description,

        @NotNull(message = "price is required")
        @DecimalMin(value = "0.00", inclusive = false, message = "price must be greater than 0")
        @Digits(integer = 16, fraction = 2, message = "price must have at most 16 integer digits and 2 decimals")
        BigDecimal price,

        @NotNull(message = "totalQuantity is required")
        @Min(value = 0, message = "totalQuantity must be >= 0")
        @Max(value = 1_000_000, message = "totalQuantity is too large")
        Integer totalQuantity) {
}
