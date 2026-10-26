package com.nexus.backend.product.service;

import com.nexus.backend.product.dto.response.ProductImagesResponse;
import com.nexus.backend.product.dto.response.UploadProductImagesResponse;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

/** Nghiệp vụ ảnh sản phẩm của seller. Mọi thao tác gắn với userId lấy từ token. */
public interface ProductImageService {

    /**
     * Upload ảnh cho sản phẩm của seller: tối đa 5 ảnh/sản phẩm (tính cả ảnh đã có), mỗi ảnh tối đa 2 MB.
     * Tất cả-hoặc-không: một file lỗi thì không file nào được lưu.
     * Sản phẩm chưa có ảnh chính thì ảnh đầu tiên được đặt làm ảnh chính.
     * Lỗi: 400 (không có file / vượt 5 ảnh / sai định dạng), 403 (không phải chủ sản phẩm),
     * 404 (không có sản phẩm), 413 (file quá 2 MB).
     */
    UploadProductImagesResponse uploadImages(Long userId, Long productId, List<MultipartFile> files);

    /**
     * Danh sách ảnh của sản phẩm (ảnh chính đầu tiên, rồi theo display_order).
     * Lỗi: 404 (không có sản phẩm, hoặc sản phẩm chưa ACTIVE mà người xem không phải chủ).
     */
    ProductImagesResponse listImages(Long userId, Long productId);
}
