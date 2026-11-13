package com.nexus.backend.common.util;

/**
 * Quy tắc ảnh sản phẩm (BR-INV-03, spec v0.6): 3-10 ảnh, mỗi ảnh tối đa 2 MB, JPEG/PNG/WebP/TIFF.
 * Thay cho giới hạn cũ "tối đa 5 ảnh" (BR-PROD-05). Tối đa áp dụng lúc upload; tối thiểu chỉ kiểm tra khi nộp duyệt.
 */
public final class ProductImageRules {

    public static final int MIN_IMAGES = 3;
    public static final int MAX_IMAGES = 10;
    public static final long MAX_FILE_BYTES = 2L * 1024 * 1024;

    private ProductImageRules() {
    }
}
