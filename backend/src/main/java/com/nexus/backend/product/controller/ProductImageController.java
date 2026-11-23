package com.nexus.backend.product.controller;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.product.dto.response.ProductImagesResponse;
import com.nexus.backend.product.dto.response.UploadProductImagesResponse;
import com.nexus.backend.product.service.ProductImageService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Ảnh sản phẩm — đường dẫn theo API_LIST_FULL.md (mục ProductImage).
 * Quyền SELLER được khai báo ở SecurityConfig; userId luôn lấy từ token, không nhận từ client.
 */
@RestController
@RequestMapping("/api/v1/product")
@Tag(name = "Product Image", description = "Upload ảnh cho sản phẩm trong inventory của seller")
public class ProductImageController {

    private final ProductImageService productImageService;

    public ProductImageController(ProductImageService productImageService) {
        this.productImageService = productImageService;
    }

    @Operation(summary = "Upload ảnh cho sản phẩm của tôi (multipart/form-data, field `files`)",
            description = "Tối đa 10 ảnh/sản phẩm, mỗi ảnh tối đa 2 MB, định dạng jpg/png/webp. "
                    + "Nếu sản phẩm chưa có ảnh chính thì ảnh đầu tiên tự động là ảnh chính. "
                    + "Tất cả-hoặc-không: một file không hợp lệ thì không ảnh nào được lưu.")
    @PostMapping(value = "/{productId}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<UploadProductImagesResponse> uploadImages(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long productId,
            @RequestPart(value = "files", required = false) List<MultipartFile> files) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(productImageService.uploadImages(principal.userId(), productId, files));
    }

    @Operation(summary = "Tải ảnh cho bản chỉnh sửa của sản phẩm đã duyệt (multipart, field `files`)",
            description = "Chỉ lưu file và trả URL, không đổi bộ ảnh đang bán. Gửi các URL trong image_urls của PUT /product/{id}; "
                    + "bộ ảnh mới áp dụng khi REVIEW duyệt bản chỉnh sửa (v0.8 BR-MOD-04).")
    @PostMapping(value = "/{productId}/revision-images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<java.util.Map<String, Object>> stageRevisionImages(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long productId,
            @RequestPart(value = "files", required = false) List<MultipartFile> files) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(java.util.Map.of("image_urls", productImageService.stageRevisionImages(principal.userId(), productId, files)));
    }

    @Operation(summary = "Danh sách ảnh của sản phẩm (ảnh chính đứng đầu, sắp theo display_order)")
    @GetMapping("/{productId}/images")
    public ProductImagesResponse getImages(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long productId) {
        return productImageService.listImages(principal.userId(), productId);
    }
}
