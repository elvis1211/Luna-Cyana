package com.nexus.backend.product.service.impl;

import com.nexus.backend.common.config.StorageProperties;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.ProductImageRules;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.product.dto.response.ProductImageResponse;
import com.nexus.backend.product.dto.response.ProductImagesResponse;
import com.nexus.backend.product.dto.response.UploadProductImagesResponse;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.product.enums.ReviewStatus;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import com.nexus.backend.product.service.ProductImageService;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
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

    /** Tối đa số ảnh của MỘT sản phẩm = 10 (BR-INV-03, thay cho bản cũ BR-PROD-05 tối đa 5). */
    static final int MAX_FILES = ProductImageRules.MAX_IMAGES;
    /**
     * Dung lượng tối đa mỗi ảnh = 2 MB. Khớp MAX_PHOTO_MB ở frontend.
     * Giới hạn tầng container nằm ở spring.servlet.multipart.max-file-size (application.yml), phải >= số này.
     */
    static final long MAX_FILE_BYTES = ProductImageRules.MAX_FILE_BYTES;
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
        Product product = productRepository.findByIdForUpdate(productId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
        if (!inventoryRepository.existsByUserUserIdAndProductProductId(userId, productId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You do not own this product");
        }
        // Đang chờ duyệt thì không đổi dữ liệu (AC-04); đã duyệt thì bản đang bán không được đổi trực tiếp (BR-MOD-02).
        if (product.getReviewStatus() == ReviewStatus.PENDING_REVIEW || product.getReviewStatus() == ReviewStatus.APPROVED) {
            throw new ApiException(HttpStatus.CONFLICT, "Images cannot be changed while the product is "
                    + product.getReviewStatus());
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
        rejectDuplicates(uploads, currentImageUrls(productId));

        List<String> urls = store(productId, uploads, types);
        return persistUploaded(product, productId, urls);
    }

    /** Ghi file ra đĩa (tên do server sinh). Nếu transaction rollback (hoặc commit lỗi) thì xoá các file đã ghi. */
    private List<String> store(Long productId, List<MultipartFile> uploads, List<ImageType> types) {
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
        return urls;
    }

    private UploadProductImagesResponse persistUploaded(Product product, Long productId, List<String> urls) {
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
    @Transactional
    public List<String> stageRevisionImages(Long userId, Long productId, List<MultipartFile> files) {
        Product product = productRepository.findByIdForUpdate(productId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
        if (!inventoryRepository.existsByUserUserIdAndProductProductId(userId, productId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You do not own this product");
        }
        if (product.getReviewStatus() != ReviewStatus.APPROVED) {
            throw new ApiException(HttpStatus.CONFLICT, "Only approved products take revision images; edit images directly instead");
        }
        if (productRepository.hasActiveConsignment(productId)) {
            throw new ApiException(HttpStatus.CONFLICT, "Product has a consignment request in progress; withdraw it before editing");
        }
        List<MultipartFile> uploads = files == null ? List.of() : files.stream().filter(f -> f != null && !f.isEmpty()).toList();
        if (uploads.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "No file");
        }
        if (uploads.size() > MAX_FILES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Too many files (max " + MAX_FILES + " photos per product)");
        }
        List<ImageType> types = new ArrayList<>(uploads.size());
        for (MultipartFile file : uploads) {
            types.add(validate(file));
        }
        rejectDuplicates(uploads, currentImageUrls(productId));
        return store(productId, uploads, types);
    }

    @Override
    @Transactional(readOnly = true)
    public List<String> currentImageUrls(Long productId) {
        return productImageRepository.findByProductIds(List.of(productId)).stream()
                .sorted(java.util.Comparator.comparing((ProductImage i) -> !Boolean.TRUE.equals(i.getIsPrimary()))
                        .thenComparing(i -> i.getDisplayOrder() == null ? Integer.MAX_VALUE : i.getDisplayOrder())
                        .thenComparing(ProductImage::getImageId))
                .map(ProductImage::getImageUrl).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<String> validateRevisionImages(Long productId, List<String> urls) {
        List<String> clean = urls.stream().map(u -> u == null ? "" : u.trim()).toList();
        if (clean.stream().anyMatch(String::isEmpty) || new java.util.HashSet<>(clean).size() != clean.size()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "imageUrls must not contain blanks or duplicates");
        }
        if (clean.size() < ProductImageRules.MIN_IMAGES || clean.size() > ProductImageRules.MAX_IMAGES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Product must have " + ProductImageRules.MIN_IMAGES + " to "
                    + ProductImageRules.MAX_IMAGES + " images");
        }
        List<String> current = currentImageUrls(productId);
        String staged = storage.imageUrl("product-" + productId + "-");
        for (String url : clean) {
            if (!current.contains(url) && !url.startsWith(staged)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Image " + url + " does not belong to this product");
            }
        }
        if (hasDuplicateContent(clean)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, DUPLICATE_MESSAGE);
        }
        return clean;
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

    @Override
    @Transactional(readOnly = true)
    public List<String> checkImagesForSubmit(Long productId) {
        List<ProductImage> images = productImageRepository.findByProductIds(List.of(productId));
        List<String> errors = new ArrayList<>();
        if (images.size() < ProductImageRules.MIN_IMAGES || images.size() > ProductImageRules.MAX_IMAGES) {
            errors.add("Product must have " + ProductImageRules.MIN_IMAGES + " to " + ProductImageRules.MAX_IMAGES
                    + " images (has " + images.size() + ")");
        }
        Path dir = Paths.get(storage.imageDir()).toAbsolutePath().normalize();
        for (ProductImage image : images) {
            String problem = checkStoredImage(dir, image.getImageUrl());
            if (problem != null) {
                errors.add(problem);
            }
        }
        if (hasDuplicateContent(images.stream().map(ProductImage::getImageUrl).toList())) {
            errors.add(DUPLICATE_MESSAGE);
        }
        return errors;
    }

    /** Ảnh nộp duyệt phải là file lưu trong kho ảnh của dự án. */
    private String checkStoredImage(Path dir, String imageUrl) {
        try {
            URI image = URI.create(imageUrl == null ? "" : imageUrl);
            URI base = URI.create(storage.publicBaseUrl());
            String path = image.getPath();
            String prefix = (image.isAbsolute() ? base.getPath() : "") + storage.imageUrlPath() + "/";
            if ((image.isAbsolute() && (!base.getScheme().equalsIgnoreCase(image.getScheme())
                    || !base.getRawAuthority().equalsIgnoreCase(image.getRawAuthority())))
                    || (!image.isAbsolute() && image.getRawAuthority() != null)
                    || path == null || !path.startsWith(prefix)) {
                return "Images must be uploaded to Nexus before submission";
            }
            Path file = dir.resolve(path.substring(prefix.length())).normalize();
            if (!file.startsWith(dir) || !Files.isRegularFile(file)
                    || !file.toRealPath().startsWith(dir.toRealPath())) {
                return "Image file is missing from Nexus storage";
            }
            String fileName = file.getFileName().toString();
            if (Files.size(file) > MAX_FILE_BYTES) {
                return "Image " + fileName + " is larger than " + (MAX_FILE_BYTES / (1024 * 1024)) + " MB";
            }
            byte[] header;
            try (InputStream in = Files.newInputStream(file)) {
                header = in.readNBytes(ImageType.HEADER_BYTES);
            }
            if (ImageType.detect(header) == null) {
                return "Image " + fileName + " has an unsupported format (jpg, png or webp only)";
            }
        } catch (IOException | IllegalArgumentException ex) {
            return "Image could not be read from Nexus storage";
        }
        return null;
    }

    // ------------------------------------------------------------------ ảnh trùng trong cùng sản phẩm

    /** Một sản phẩm không được có hai ảnh giống hệt nhau (so nội dung file, đổi tên file vẫn bị phát hiện) */
    static final String DUPLICATE_MESSAGE = "Duplicate image: a product cannot have the same photo twice";

    /** Chặn file trùng nhau trong cùng lần tải, hoặc trùng một ảnh sản phẩm đang có */
    private void rejectDuplicates(List<MultipartFile> uploads, List<String> existingUrls) {
        Path dir = Paths.get(storage.imageDir()).toAbsolutePath().normalize();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (String url : existingUrls) {
            String h = hashOfStored(dir, url);
            if (h != null) {
                seen.add(h);
            }
        }
        for (MultipartFile file : uploads) {
            String h;
            try (InputStream in = file.getInputStream()) {
                h = sha256(in);
            } catch (IOException ex) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Could not read the uploaded file");
            }
            if (!seen.add(h)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, DUPLICATE_MESSAGE);
            }
        }
    }

    private boolean hasDuplicateContent(List<String> urls) {
        Path dir = Paths.get(storage.imageDir()).toAbsolutePath().normalize();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (String url : urls) {
            String h = hashOfStored(dir, url);
            if (h != null && !seen.add(h)) {
                return true;
            }
        }
        return false;
    }

    /** Mã băm của file ảnh đã lưu trên máy chủ; null nếu URL không trỏ tới file của Nexus hoặc không đọc được */
    private String hashOfStored(Path dir, String imageUrl) {
        try {
            URI image = URI.create(imageUrl == null ? "" : imageUrl);
            URI base = URI.create(storage.publicBaseUrl());
            // Chỉ so ảnh nằm trong kho ảnh của Nexus (cùng host với backend hoặc đường dẫn tương đối); ảnh host ngoài bỏ qua
            if (image.isAbsolute() && !base.getRawAuthority().equalsIgnoreCase(image.getRawAuthority())) {
                return null;
            }
            String path = image.getPath();
            String prefix = storage.imageUrlPath() + "/";
            int at = path == null ? -1 : path.indexOf(prefix);
            if (at < 0) {
                return null;
            }
            Path file = dir.resolve(path.substring(at + prefix.length())).normalize();
            if (!file.startsWith(dir) || !Files.isRegularFile(file)) {
                return null;
            }
            try (InputStream in = Files.newInputStream(file)) {
                return sha256(in);
            }
        } catch (IOException | IllegalArgumentException ex) {
            return null;
        }
    }

    private static String sha256(InputStream in) throws IOException {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) {
                md.update(buf, 0, n);
            }
            return java.util.HexFormat.of().formatHex(md.digest());
        } catch (java.security.NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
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
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file type (jpg, png or webp only)");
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
