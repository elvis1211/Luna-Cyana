package com.nexus.backend.product.dto.response;

import java.util.List;

/** Body 201 của POST /product/{productId}/images (khớp UploadProductImagesResponse ở frontend). */
public record UploadProductImagesResponse(String message, List<ProductImageResponse> data) {
}
