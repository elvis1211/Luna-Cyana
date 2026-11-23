package com.nexus.backend.product.service;

import com.nexus.backend.product.dto.response.ProductImagesResponse;
import com.nexus.backend.product.dto.response.UploadProductImagesResponse;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

/** Nghiệp vụ ảnh sản phẩm của seller. Mọi thao tác gắn với userId lấy từ token. */
public interface ProductImageService {

    /**
     * Upload ảnh cho sản phẩm của seller: tối đa 10 ảnh/sản phẩm (tính cả ảnh đã có, BR-INV-03), mỗi ảnh tối đa 2 MB.
     * Tất cả-hoặc-không: một file lỗi thì không file nào được lưu.
     * Sản phẩm chưa có ảnh chính thì ảnh đầu tiên được đặt làm ảnh chính.
     * Lỗi: 400 (không có file / vượt 10 ảnh / sai định dạng), 403 (không phải chủ sản phẩm),
     * 404 (không có sản phẩm), 409 (sản phẩm đang chờ duyệt hoặc đã duyệt), 413 (file quá 2 MB).
     */
    UploadProductImagesResponse uploadImages(Long userId, Long productId, List<MultipartFile> files);

    /**
     * Danh sách ảnh của sản phẩm (ảnh chính đầu tiên, rồi theo display_order).
     * Lỗi: 404 (không có sản phẩm, hoặc sản phẩm chưa ACTIVE mà người xem không phải chủ).
     */
    ProductImagesResponse listImages(Long userId, Long productId);

    /**
     * Kiểm tra ảnh của sản phẩm trước khi nộp duyệt: 3-10 ảnh; ảnh lưu trên server phải còn file, <= 2 MB và đúng
     * định dạng (JPEG/PNG/WebP). Ảnh là URL ngoài hệ thống chỉ được đếm. Trả danh sách thông báo lỗi (rỗng = hợp lệ).
     */
    List<String> checkImagesForSubmit(Long productId);

    /**
     * v0.8 BR-MOD-04: tải ảnh cho bản chỉnh sửa của sản phẩm ĐÃ DUYỆT. Chỉ lưu file và trả URL, không đổi bộ ảnh đang bán;
     * Seller gửi các URL này trong imageUrls của PUT /product/{id}, bộ ảnh mới chỉ áp dụng khi REVIEW duyệt bản chỉnh sửa.
     * Lỗi: 400/413 như upload thường, 403 không phải chủ, 404 không có sản phẩm, 409 sản phẩm chưa duyệt hoặc đang bị khoá.
     */
    List<String> stageRevisionImages(Long userId, Long productId, List<MultipartFile> files);

    /** URL ảnh hiện tại theo thứ tự hiển thị (ảnh bìa trước) */
    List<String> currentImageUrls(Long productId);

    /**
     * Kiểm tra bộ ảnh đề xuất cho bản chỉnh sửa: 3-10 ảnh, không trùng, mỗi URL là ảnh hiện có của sản phẩm hoặc ảnh
     * vừa tải cho sản phẩm này (không nhận URL ngoài). Trả danh sách đã chuẩn hoá; sai thì 400.
     */
    List<String> validateRevisionImages(Long productId, List<String> urls);
}
