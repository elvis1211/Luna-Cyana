package com.nexus.backend.inventory.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** Một dòng của GET /product/my_products (khớp type MyProduct trong frontend/src/types/product.ts). */
public record MyProductResponse(
        /** Id số dưới dạng chuỗi (FE khai báo product_id: string). */
        @JsonProperty("product_id") String productId,
        @JsonProperty("product_name") String productName,
        @JsonProperty("category_name") String categoryName,
        @JsonProperty("price") BigDecimal price,
        @JsonProperty("primary_image_url") String primaryImageUrl,
        @JsonProperty("status") String status,
        @JsonProperty("has_active_auction") boolean hasActiveAuction,
        @JsonProperty("created_at") OffsetDateTime createdAt,
        /** DRAFT | PENDING_REVIEW | APPROVED | REJECTED (AC-05). */
        @JsonProperty("review_status") String reviewStatus,
        /** Lý do bị từ chối; null nếu chưa bị từ chối. */
        @JsonProperty("reject_reason") String rejectReason,
        /** DIRECT_SALE | CONSIGNMENT; null với sản phẩm cũ chưa có kênh. */
        @JsonProperty("sales_channel") String salesChannel,
        /** Tổng số lượng tồn kho của seller cho sản phẩm này. */
        @JsonProperty("total_quantity") Integer totalQuantity) {

    /** Constructor cũ (8 tham số) — giữ để code đang dùng bản cũ vẫn compile. */
    public MyProductResponse(String productId, String productName, String categoryName, BigDecimal price,
                             String primaryImageUrl, String status, boolean hasActiveAuction, OffsetDateTime createdAt) {
        this(productId, productName, categoryName, price, primaryImageUrl, status, hasActiveAuction, createdAt,
                null, null, null, null);
    }
}
