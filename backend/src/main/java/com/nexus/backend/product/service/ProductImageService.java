package com.nexus.backend.product.service;

import com.nexus.backend.product.dto.response.UploadProductImagesResponse;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

/** Nghiệp vụ ảnh sản phẩm của seller. Mọi thao tác gắn với userId lấy từ token. */
public interface ProductImageService {

    /**
     * Upload 1..10 ảnh cho sản phẩm của seller. Tất cả-hoặc-không: một file lỗi thì không file nào được lưu.
     * Sản phẩm chưa có ảnh chính thì ảnh đầu tiên được đặt làm ảnh chính.
     * Lỗi: 400 (không có file / quá 10 file / sai định dạng), 403 (không phải chủ sản phẩm),
     * 404 (không có sản phẩm), 413 (file quá lớn).
     */
    UploadProductImagesResponse uploadImages(Long userId, Long productId, List<MultipartFile> files);
}
