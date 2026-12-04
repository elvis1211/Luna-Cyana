package com.nexus.backend.inventory.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.nexus.backend.product.constant.ProductLimits;
import com.nexus.backend.product.enums.SalesChannel;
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
 * warehouseId, sku, imageUrl, productCondition, productBranch là tuỳ chọn.
 */
public record CreateProductRequest(
        /** Id danh mục đúng như GET /category/category_list trả về ("CAT-001"), hoặc số thuần ("1"). */
        @NotBlank(message = "categoryId is required")
        @Size(max = 30, message = "categoryId is too long")
        String categoryId,

        @NotBlank(message = "productName is required")
        @Size(max = 255, message = "productName must be at most 255 characters")
        String productName,

        @Size(max = ProductLimits.CONDITION_MAX, message = "productCondition must be at most " + ProductLimits.CONDITION_MAX + " characters")
        String productCondition,

        @Size(max = 100, message = "productBranch must be at most 100 characters")
        String productBranch,

        /** Độ dài kiểm tra ở service, sau khi đã bỏ khoảng trắng hai đầu. */
        String description,

        /** Bắt buộc với Kho Mua ngay; Kho Ký Gửi không nhập giá (giá sàn mong muốn khai báo khi gửi yêu cầu ký gửi) */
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
        String imageUrl,

        /** DIRECT_SALE (Kho Bày Bán) hoặc CONSIGNMENT (Kho Ký Gửi); không đổi được sau khi tạo (BR-INV-01). Nhận cả "sales_channel". */
        @JsonAlias("sales_channel")
        SalesChannel salesChannel,

        /** Số seri (tuỳ chọn). Có số seri thì totalQuantity phải bằng 1 khi nộp duyệt. Nhận cả "serial_number". */
        @JsonAlias("serial_number")
        @Size(max = 100, message = "serialNumber must be at most 100 characters")
        String serialNumber,
        @Min(value=1, message="Khối lượng đóng gói phải từ 1 g") @Max(value=50000, message="Khối lượng đóng gói tối đa 50.000 g")
        Integer shippingWeightGrams,
        @Min(value=1, message="Chiều dài đóng gói phải từ 1 cm") @Max(value=200, message="Chiều dài đóng gói tối đa 200 cm")
        Integer shippingLengthCm,
        @Min(value=1, message="Chiều rộng đóng gói phải từ 1 cm") @Max(value=200, message="Chiều rộng đóng gói tối đa 200 cm")
        Integer shippingWidthCm,
        @Min(value=1, message="Chiều cao đóng gói phải từ 1 cm") @Max(value=200, message="Chiều cao đóng gói tối đa 200 cm")
        Integer shippingHeightCm) {

    public CreateProductRequest(String categoryId,String productName,String productCondition,String productBranch,
            String description,BigDecimal price,Long warehouseId,String sku,Integer totalQuantity,String imageUrl,
            SalesChannel salesChannel,String serialNumber) {
        this(categoryId,productName,productCondition,productBranch,description,price,warehouseId,sku,totalQuantity,imageUrl,salesChannel,serialNumber,null,null,null,null);
    }

    /** Constructor cũ (10 tham số, chưa có salesChannel/serialNumber) — giữ để code và test đang dùng bản cũ vẫn compile. */
    public CreateProductRequest(String categoryId, String productName, String productCondition, String productBranch,
                                String description, BigDecimal price, Long warehouseId, String sku,
                                Integer totalQuantity, String imageUrl) {
        this(categoryId, productName, productCondition, productBranch, description, price, warehouseId, sku,
                totalQuantity, imageUrl, null, null);
    }
}
