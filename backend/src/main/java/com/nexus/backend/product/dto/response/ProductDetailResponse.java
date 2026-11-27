package com.nexus.backend.product.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Body của GET /product/{productId} (khớp ProductDetail trong frontend/src/types/product.ts — key camelCase).
 * totalQuantity và hasActiveAuction chỉ có khi người xem là CHỦ sản phẩm (dữ liệu tồn kho của seller);
 * với người khác hai key này không xuất hiện trong JSON. Cũng vậy với reviewStatus, rejectReason, salesChannel và
 * serialNumber (AC-05: seller xem sản phẩm của mình kèm trạng thái duyệt và lý do từ chối).
 */
public record ProductDetailResponse(
        @JsonProperty("productId") String productId,
        @JsonProperty("categoryId") String categoryId,
        @JsonProperty("discountId") String discountId,
        @JsonProperty("productName") String productName,
        @JsonProperty("description") String description,
        @JsonProperty("price") BigDecimal price,
        @JsonProperty("currency") String currency,
        @JsonProperty("categoryName") String categoryName,
        @JsonProperty("status") String status,
        @JsonProperty("createdAt") Instant createdAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("brand") String brand,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("conditionNote") String conditionNote,
        @JsonProperty("images") List<Image> images,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("totalQuantity") Integer totalQuantity,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("hasActiveAuction") Boolean hasActiveAuction,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("reviewStatus") String reviewStatus,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("rejectReason") String rejectReason,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("salesChannel") String salesChannel,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("serialNumber") String serialNumber,
        /* Người bán (USR-007): thẻ cửa hàng trên trang chi tiết, bấm vào mở trang cửa hàng */
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("sellerId") String sellerId,
        /* Số còn mua được ngay (0 = hết hàng): Buyer thấy để tính số lượng đặt */
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("stockQuantity") Long stockQuantity,
        @JsonProperty("shippingWeightGrams") Integer shippingWeightGrams,
        @JsonProperty("shippingLengthCm") Integer shippingLengthCm,
        @JsonProperty("shippingWidthCm") Integer shippingWidthCm,
        @JsonProperty("shippingHeightCm") Integer shippingHeightCm,
        /* Chủ sản phẩm: hồ sơ ký gửi đang chạy (kể cả khi phiên đã kết thúc mà chưa đóng hồ sơ) -> khoá sửa, chỉ bổ sung số đo còn thiếu */
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonProperty("hasActiveConsignment") Boolean hasActiveConsignment) {

    /** Constructor 15 tham số (có dữ liệu tồn kho, chưa có thông tin duyệt) — giữ để code đang dùng bản cũ vẫn compile. */
    public ProductDetailResponse(String productId, String categoryId, String discountId, String productName,
                                 String description, BigDecimal price, String currency, String categoryName,
                                 String status, Instant createdAt, String brand, String conditionNote,
                                 List<Image> images, Integer totalQuantity, Boolean hasActiveAuction) {
        this(productId, categoryId, discountId, productName, description, price, currency, categoryName,
                status, createdAt, brand, conditionNote, images, totalQuantity, hasActiveAuction,
                null, null, null, null, null, null, null, null, null, null, null);
    }

    /** Constructor cũ (13 tham số, không có dữ liệu tồn kho) — giữ để code đang dùng bản cũ vẫn compile. */
    public ProductDetailResponse(String productId, String categoryId, String discountId, String productName,
                                 String description, BigDecimal price, String currency, String categoryName,
                                 String status, Instant createdAt, String brand, String conditionNote,
                                 List<Image> images) {
        this(productId, categoryId, discountId, productName, description, price, currency, categoryName,
                status, createdAt, brand, conditionNote, images, null, null, null, null, null, null, null, null, null, null, null, null, null);
    }

    /** Ảnh lưu trữ của lot; ảnh đầu tiên là ảnh chính. */
    public record Image(
            @JsonProperty("url") String url,
            @JsonProperty("caption") String caption) {
    }
}
