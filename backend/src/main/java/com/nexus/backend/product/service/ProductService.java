package com.nexus.backend.product.service;

import com.nexus.backend.product.dto.request.ProductListFilter;
import com.nexus.backend.product.dto.response.ProductDetailResponse;
import com.nexus.backend.product.dto.response.ProductListResponse;

/** Các API đọc sản phẩm. */
public interface ProductService {
    ProductListResponse listPublicProducts(ProductListFilter filter);


    /**
     * Chi tiết sản phẩm cho trang lot; productId dạng "PRD-007" hoặc "7".
     * Chỉ trả khi sản phẩm ACTIVE hoặc đang có phiên đấu giá công khai, ngược lại 404 (không lộ bản nháp của seller).
     */
    ProductDetailResponse getProductDetail(String productId);

    /**
     * Như trên, nhưng biết người xem là ai: CHỦ sản phẩm (seller có dòng tồn kho) xem được mọi trạng thái
     * (kể cả DRAFT/INACTIVE) và nhận thêm totalQuantity, hasActiveAuction. userId null = không xác định người xem.
     */
    ProductDetailResponse getProductDetail(Long userId, String productId);
}
