package com.nexus.backend.product.enums;

/**
 * Trạng thái duyệt của sản phẩm (cột catalog.product.review_status, V26). Khác với cột {@code status} (đang bán / ngừng bán).
 * Chỉ sản phẩm APPROVED mới hiện công khai cho người mua (BR-MOD-01).
 */
public enum ReviewStatus {
    DRAFT,
    PENDING_REVIEW,
    APPROVED,
    REJECTED
}
