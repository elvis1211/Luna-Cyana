package com.nexus.backend.inventory.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/**
 * Body của POST /api/v1/product/create_product — thêm sản phẩm mới vào inventory của seller đang đăng nhập.
 * Field JSON camelCase theo API_LIST_FULL.md (mục Product #1).
 * warehouseId, sku, imageUrl, productCondition, productBranch, description là tuỳ chọn.
 */
public record CreateProductRequest(
        /** Id danh mục đúng như GET /category/category_list trả về ("CAT-001"), hoặc số thuần ("1"). */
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

        @Size(max = 10000, message = "description must be at most 10000 characters")
        String description,

        @NotNull(message = "price is required")
        @DecimalMin(value = "0.00", inclusive = false, message = "price must be greater than 0")
        @Digits(integer = 16, fraction = 2, message = "price must have at most 16 integer digits and 2 decimals")
        BigDecimal price,

        /** Bỏ trống = dùng kho mặc định (kho có id nhỏ nhất). */
        Long warehouseId,

        /** Bỏ trống = server tự sinh "SKU-<productId>". */
        @Size(max = 100, message = "sku must be at most 100 characters")
        String sku,

        @NotNull(message = "totalQuantity is required")
        @Min(value = 0, message = "totalQuantity must be >= 0")
        @Max(value = 1_000_000, message = "totalQuantity is too large")
        Integer totalQuantity,

        /** Ảnh chính (http/https hoặc đường dẫn bắt đầu bằng "/"). Upload file: POST /product/{productId}/images (ProductImageController). */
        @Size(max = 2048, message = "imageUrl must be at most 2048 characters")
        @Pattern(regexp = "^(https?://|/)\\S+$", message = "imageUrl must be an http(s) URL or an absolute path")
        String imageUrl) {
}
