package com.nexus.backend.product.service;

import com.nexus.backend.product.dto.response.ProductDetailResponse;

/** Các API đọc sản phẩm phía người mua. */
public interface ProductService {

    /**
     * Chi tiết sản phẩm cho trang lot; productId dạng "PRD-007" hoặc "7".
     * Chỉ trả khi sản phẩm ACTIVE hoặc đang có phiên đấu giá công khai, ngược lại 404 (không lộ bản nháp của seller).
     */
    ProductDetailResponse getProductDetail(String productId);
}
