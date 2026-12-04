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

        @NotNull(message = "totalQuantity is required")
        @Min(value = 0, message = "totalQuantity must be >= 0")
        @Max(value = 1_000_000, message = "totalQuantity is too large")
        Integer totalQuantity,

        /** Tuỳ chọn. Khác kênh đã có -> 409 (BR-INV-01); sản phẩm cũ chưa có kênh thì được đặt một lần. Nhận cả "sales_channel". */
        @JsonAlias("sales_channel")
        SalesChannel salesChannel,

        /** Số seri; bỏ trống = xoá số seri (PUT thay toàn bộ như các trường khác). Nhận cả "serial_number". */
        @JsonAlias("serial_number")
        @Size(max = 100, message = "serialNumber must be at most 100 characters")
        String serialNumber,

        /**
         * Tuỳ chọn, chỉ cho sản phẩm đã duyệt (v0.8 BR-MOD-04): bộ ảnh mới theo thứ tự, ảnh đầu là ảnh bìa. Mỗi URL là ảnh
         * hiện có của sản phẩm hoặc ảnh vừa tải qua POST /product/{id}/revision-images. Null = giữ nguyên ảnh.
         * Đổi ảnh là đổi nội dung nên đi vào bản chỉnh sửa chờ REVIEW duyệt. Nhận cả "image_urls".
         */
        @JsonAlias("image_urls")
        @Size(max = 10, message = "at most 10 images")
        java.util.List<String> imageUrls,
        @Min(value=1, message="Khối lượng đóng gói phải từ 1 g") @Max(value=50000, message="Khối lượng đóng gói tối đa 50.000 g")
        Integer shippingWeightGrams,
        @Min(value=1, message="Chiều dài đóng gói phải từ 1 cm") @Max(value=200, message="Chiều dài đóng gói tối đa 200 cm")
        Integer shippingLengthCm,
        @Min(value=1, message="Chiều rộng đóng gói phải từ 1 cm") @Max(value=200, message="Chiều rộng đóng gói tối đa 200 cm")
        Integer shippingWidthCm,
        @Min(value=1, message="Chiều cao đóng gói phải từ 1 cm") @Max(value=200, message="Chiều cao đóng gói tối đa 200 cm")
        Integer shippingHeightCm) {

    public UpdateProductRequest(String categoryId,String productName,String productCondition,String productBranch,
            String description,BigDecimal price,Integer totalQuantity,SalesChannel salesChannel,String serialNumber,java.util.List<String> imageUrls) {
        this(categoryId,productName,productCondition,productBranch,description,price,totalQuantity,salesChannel,serialNumber,imageUrls,null,null,null,null);
    }

    /** Constructor cũ (7 tham số) — giữ để code và test đang dùng bản cũ vẫn compile. */
    public UpdateProductRequest(String categoryId, String productName, String productCondition, String productBranch,
                                String description, BigDecimal price, Integer totalQuantity) {
        this(categoryId, productName, productCondition, productBranch, description, price, totalQuantity, null, null, null);
    }

    /** Constructor 9 tham số trước khi có imageUrls */
    public UpdateProductRequest(String categoryId, String productName, String productCondition, String productBranch,
                                String description, BigDecimal price, Integer totalQuantity, SalesChannel salesChannel,
                                String serialNumber) {
        this(categoryId, productName, productCondition, productBranch, description, price, totalQuantity, salesChannel,
                serialNumber, null);
    }
}
