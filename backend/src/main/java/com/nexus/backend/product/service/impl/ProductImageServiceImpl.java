package com.nexus.backend.product.service.impl;

import com.nexus.backend.common.config.StorageProperties;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.product.dto.response.ProductImageResponse;
import com.nexus.backend.product.dto.response.ProductImagesResponse;
import com.nexus.backend.product.dto.response.UploadProductImagesResponse;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import com.nexus.backend.product.service.ProductImageService;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Service
public class ProductImageServiceImpl implements ProductImageService {

    private static final Logger log = LoggerFactory.getLogger(ProductImageServiceImpl.class);

    /** Tối đa số ảnh của MỘT sản phẩm (yêu cầu: chỉ cho upload tối đa 5 ảnh). Khớp MAX_PHOTOS ở frontend. */
    static final int MAX_FILES = 5;
    /**
     * Dung lượng tối đa mỗi ảnh = 2 MB (yêu cầu). Khớp MAX_PHOTO_MB ở frontend.
     * Giới hạn tầng container nằm ở spring.servlet.multipart.max-file-size (application.yml), phải >= số này.
     */
    static final long MAX_FILE_BYTES = 2L * 1024 * 1024;
    /** HTTP 413. Dùng valueOf(int) vì tên hằng PAYLOAD_TOO_LARGE / CONTENT_TOO_LARGE khác nhau giữa các bản Spring. */
    private static final HttpStatus TOO_LARGE = HttpStatus.valueOf(413);

    private final ProductRepository productRepository;
    private final ProductImageRepository productImageRepository;
    private final InventoryRepository inventoryRepository;
    private final StorageProperties storage;

    public ProductImageServiceImpl(ProductRepository productRepository,
                                   ProductImageRepository productImageRepository,
                                   InventoryRepository inventoryRepository,
                                   StorageProperties storage) {
        this.productRepository = productRepository;
        this.productImageRepository = productImageRepository;
        this.inventoryRepository = inventoryRepository;
        this.storage = storage;
    }

    @Override
    @Transactional
    public UploadProductImagesResponse uploadImages(Long userId, Long productId, List<MultipartFile> files) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
        if (!inventoryRepository.existsByUserUserIdAndProductProductId(userId, productId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You do not own this product");
        }

        List<MultipartFile> uploads = files == null ? List.of()
                : files.stream().filter(f -> f != null && !f.isEmpty()).toList();
        if (uploads.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "No file");
        }
        // Giới hạn tính trên TỔNG số ảnh của sản phẩm (ảnh đã có + ảnh mới), không chỉ trong một lần upload.
        long existing = productImageRepository.countByProductProductId(productId);
        if (existing + uploads.size() > MAX_FILES) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Too many files (max " + MAX_FILES + " photos per product, already has " + existing + ")");
        }

        // Bước 1: kiểm tra TẤT CẢ file trước khi ghi bất cứ thứ gì (tất cả-hoặc-không).
        List<ImageType> types = new ArrayList<>(uploads.size());
        for (MultipartFile file : uploads) {
            types.add(validate(file));
        }

        // Bước 2: ghi file ra đĩa. Nếu transaction rollback (hoặc commit lỗi) thì xoá các file đã ghi.
        List<Path> written = new ArrayList<>(uploads.size());
        registerCleanupOnRollback(written);
        Path dir = Paths.get(storage.imageDir()).toAbsolutePath().normalize();
        List<String> urls = new ArrayList<>(uploads.size());
        try {
            Files.createDirectories(dir);
            for (int i = 0; i < uploads.size(); i++) {
                // Tên file do server sinh (không dùng tên client gửi) -> không có path traversal / ghi đè.
                String fileName = "product-" + productId + "-" + UUID.randomUUID() + "." + types.get(i).extension();
                Path target = dir.resolve(fileName);
                try (InputStream in = uploads.get(i).getInputStream()) {
                    Files.copy(in, target);
                }
                written.add(target);
                urls.add(storage.imageUrl(fileName));
            }
        } catch (IOException ex) {
            log.error("Could not store images for product {}", productId, ex);
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not store images");
        }

        // Bước 3: ghi DB. Sản phẩm chưa có ảnh chính -> ảnh đầu tiên của lần upload này là ảnh chính.
        boolean hasPrimary = productImageRepository.hasPrimaryImage(productId);
        int lastOrder = productImageRepository.findMaxDisplayOrder(productId);
        List<ProductImage> images = new ArrayList<>(urls.size());
        for (int i = 0; i < urls.size(); i++) {
            ProductImage image = new ProductImage();
            image.setProduct(product);
            image.setImageUrl(urls.get(i));
            image.setIsPrimary(!hasPrimary && i == 0);
            image.setDisplayOrder(lastOrder + i + 1);
            images.add(image);
        }
        List<ProductImage> saved = productImageRepository.saveAll(images);

        List<ProductImageResponse> data = saved.stream()
                .map(img -> new ProductImageResponse(
                        String.valueOf(img.getImageId()),
                        String.valueOf(productId),
                        img.getImageUrl(),
                        Boolean.TRUE.equals(img.getIsPrimary()),
                        img.getDisplayOrder()))
                .toList();
        return new UploadProductImagesResponse("Images uploaded", data);
    }

    @Override
    @Transactional(readOnly = true)
    public ProductImagesResponse listImages(Long userId, Long productId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
        // Chủ sản phẩm xem được mọi trạng thái; người khác chỉ thấy sản phẩm ACTIVE và đã duyệt
        // (review_status = APPROVED, BR-MOD-01) — giống GET /product/{id}.
        boolean owner = userId != null && inventoryRepository.existsByUserUserIdAndProductProductId(userId, productId);
        if (!owner && (!"ACTIVE".equalsIgnoreCase(product.getStatus()) || !product.isApproved())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found");
        }
        // findByProductIds: ảnh chính đứng trước, sau đó theo display_order -> ảnh đầu tiên luôn là ảnh chính.
        List<ProductImageResponse> data = productImageRepository.findByProductIds(List.of(productId)).stream()
                .map(img -> new ProductImageResponse(
                        String.valueOf(img.getImageId()),
                        String.valueOf(productId),
                        img.getImageUrl(),
                        Boolean.TRUE.equals(img.getIsPrimary()),
                        img.getDisplayOrder()))
                .toList();
        return new ProductImagesResponse(String.valueOf(productId), data);
    }

    /** Kiểm tra dung lượng + định dạng thật của file; trả về định dạng đã nhận diện. */
    private static ImageType validate(MultipartFile file) {
        if (file.getSize() > MAX_FILE_BYTES) {
            throw new ApiException(TOO_LARGE, "File too large (max " + (MAX_FILE_BYTES / (1024 * 1024)) + " MB)");
        }
        byte[] header;
        try (InputStream in = file.getInputStream()) {
            header = in.readNBytes(ImageType.HEADER_BYTES);
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Could not read the uploaded file");
        }
        ImageType type = ImageType.detect(header);
        if (type == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file type (jpg, png, webp or tiff only)");
        }
        return type;
    }

    /** Xoá các file đã ghi nếu transaction không commit thành công (tránh file mồ côi trên đĩa). */
    private static void registerCleanupOnRollback(List<Path> written) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_COMMITTED) {
                    return;
                }
                for (Path file : written) {
                    try {
                        Files.deleteIfExists(file);
                    } catch (IOException ex) {
                        log.warn("Could not delete orphan image file {}", file, ex);
                    }
                }
            }
        });
    }
}
