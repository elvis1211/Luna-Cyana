package com.nexus.backend.product.constant;

/** Giới hạn độ dài các trường nội dung sản phẩm, dùng chung cho DTO, entity và migration. */
public final class ProductLimits {

    /** "Tình trạng sản phẩm" là textarea tự do (v0.8 mục 3.1–3.2); trần bằng Mô tả. Khớp V72__product_condition_free_text.sql */
    public static final int CONDITION_MAX = 2000;

    private ProductLimits() {
    }
}
