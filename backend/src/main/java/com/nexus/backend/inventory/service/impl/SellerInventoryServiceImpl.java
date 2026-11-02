package com.nexus.backend.inventory.service.impl;

import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.category.repository.CategoryRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.category.entity.Category;
import com.nexus.backend.inventory.entity.Inventory;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.inventory.entity.Warehouse;
import com.nexus.backend.inventory.dto.request.CreateProductRequest;
import com.nexus.backend.inventory.dto.request.UpdateProductRequest;
import com.nexus.backend.inventory.dto.response.CreateProductResponse;
import com.nexus.backend.inventory.dto.response.DeleteProductResponse;
import com.nexus.backend.inventory.dto.response.MyProductResponse;
import com.nexus.backend.inventory.dto.response.MyProductsResponse;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.inventory.repository.WarehouseRepository;
import com.nexus.backend.inventory.service.SellerInventoryService;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductImageRepository.PrimaryImageView;
import com.nexus.backend.product.repository.ProductRepository;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SellerInventoryServiceImpl implements SellerInventoryService {

    private static final Set<String> PRODUCT_STATUSES = Set.of("DRAFT", "ACTIVE", "INACTIVE");
    /** Phiên đấu giá còn "sống": sắp diễn ra hoặc đang diễn ra -> has_active_auction = true. */
    private static final List<String> LIVE_AUCTION_STATUSES = List.of("PENDING_REVIEW", "SCHEDULED", "ACTIVE");
    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_KEYWORD_LENGTH = 100;
    private static final String INITIAL_STATUS = "ACTIVE";
    private static final int DESCRIPTION_MIN = 25;
    private static final int DESCRIPTION_MAX = 250;

    private final ProductRepository productRepository;
    private final ProductImageRepository productImageRepository;
    private final InventoryRepository inventoryRepository;
    private final WarehouseRepository warehouseRepository;
    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;

    public SellerInventoryServiceImpl(ProductRepository productRepository,
                                      ProductImageRepository productImageRepository,
                                      InventoryRepository inventoryRepository,
                                      WarehouseRepository warehouseRepository,
                                      CategoryRepository categoryRepository,
                                      UserRepository userRepository) {
        this.productRepository = productRepository;
        this.productImageRepository = productImageRepository;
        this.inventoryRepository = inventoryRepository;
        this.warehouseRepository = warehouseRepository;
        this.categoryRepository = categoryRepository;
        this.userRepository = userRepository;
    }

    // ------------------------------------------------- Act-01 / Act-02 / Act-05

    @Override
    @Transactional(readOnly = true)
    public MyProductsResponse listMyProducts(Long userId, String keyword, String categoryId, String status,
                                             String sortBy, String order, int page, int size) {
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw badRequest("Invalid page or size (page >= 1, 1 <= size <= " + MAX_PAGE_SIZE + ")");
        }
        if (keyword != null && keyword.length() > MAX_KEYWORD_LENGTH) {
            throw badRequest("Keyword is too long");
        }
        if (isPresent(sortBy) && !"createdAt".equals(sortBy.trim())) {
            throw badRequest("Invalid sortBy (only createdAt is supported)");
        }
        Sort.Direction direction = parseDirection(order);
        String statusFilter = parseStatus(status);
        long categoryFilter = parseCategoryId(categoryId);

        // Mới nhất trước (mặc định). productId làm khoá phụ để phân trang ổn định khi trùng thời điểm tạo.
        Sort sort = Sort.by(direction, "createdAt").and(Sort.by(direction, "productId"));
        Page<Product> result = productRepository.searchSellerProducts(
                userId, likePattern(keyword), categoryFilter, statusFilter, PageRequest.of(page - 1, size, sort));

        List<Long> ids = result.getContent().stream().map(Product::getProductId).toList();
        Map<Long, String> primaryImages = new HashMap<>();
        Set<Long> inAuction = Set.of();
        if (!ids.isEmpty()) {
            for (PrimaryImageView image : productImageRepository.findPrimaryImages(ids)) {
                primaryImages.putIfAbsent(image.getProductId(), image.getImageUrl()); // dòng đầu (display_order nhỏ nhất) thắng
            }
            inAuction = Set.copyOf(productRepository.findProductIdsWithAuctionStatus(ids, LIVE_AUCTION_STATUSES));
        }

        Set<Long> liveAuctionProducts = inAuction;
        List<MyProductResponse> items = result.getContent().stream()
                .map(p -> new MyProductResponse(
                        String.valueOf(p.getProductId()),
                        p.getProductName(),
                        p.getCategory().getCategoryName(),
                        p.getPrice(),
                        primaryImages.get(p.getProductId()),
                        p.getStatus(),
                        liveAuctionProducts.contains(p.getProductId()),
                        p.getCreatedAt()))
                .toList();
        return new MyProductsResponse(page, size, result.getTotalElements(), items);
    }

    // ------------------------------------------------------------------ Act-03

    @Override
    @Transactional
    public CreateProductResponse addProduct(Long userId, CreateProductRequest request) {
        String description = validDescription(request.description());
        Long categoryId = PublicId.parse(PublicId.CATEGORY, request.categoryId());
        if (categoryId == null || categoryId < 1) {
            throw badRequest("Invalid categoryId");
        }
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Category not found"));
        if (!"ACTIVE".equalsIgnoreCase(category.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "Category is inactive");
        }
        Warehouse warehouse = resolveWarehouse(request.warehouseId());

        Product product = new Product();
        product.setCategory(category);
        product.setProductName(request.productName().trim());
        product.setProductCondition(blankToNull(request.productCondition()));
        product.setProductBranch(blankToNull(request.productBranch()));
        product.setDescription(description);
        product.setPrice(request.price());
        product.setStatus(INITIAL_STATUS);
        product.setCreatedAt(OffsetDateTime.now());
        product = productRepository.save(product);

        String imageUrl = blankToNull(request.imageUrl());
        if (imageUrl != null) {
            ProductImage image = new ProductImage();
            image.setProduct(product);
            image.setImageUrl(imageUrl);
            image.setIsPrimary(true);
            image.setDisplayOrder(1);
            productImageRepository.save(image);
        }

        Inventory inventory = new Inventory();
        inventory.setUser(userRepository.getReferenceById(userId));
        inventory.setWarehouse(warehouse);
        inventory.setProduct(product);
        String sku = blankToNull(request.sku());
        inventory.setSku(sku != null ? sku : "SKU-" + product.getProductId());
        inventory.setTotalQuantity(request.totalQuantity());
        inventory.setReservedQuantity(0);
        inventory.setUnavailableQuantity(0);
        inventory = inventoryRepository.save(inventory);

        return new CreateProductResponse(
                String.valueOf(product.getProductId()),
                PublicId.format(PublicId.CATEGORY, category.getCategoryId()),
                product.getProductName(),
                product.getDescription(),
                product.getPrice(),
                product.getStatus(),
                product.getCreatedAt(),
                String.valueOf(inventory.getInventoryId()),
                warehouse.getWarehouseId(),
                inventory.getSku(),
                inventory.getTotalQuantity(),
                imageUrl);
    }

    // ------------------------------------------------------------------ Sửa sản phẩm

    @Override
    @Transactional
    public CreateProductResponse updateProduct(Long userId, String productId, UpdateProductRequest request) {
        Long id = PublicId.parse(PublicId.PRODUCT, productId);
        if (id == null || id < 1) {
            throw badRequest("Invalid productId");
        }
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));
        List<Inventory> mine = inventoryRepository.findByUserUserIdAndProductProductId(userId, id);
        if (mine.isEmpty()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You do not own this product");
        }
        // Giá sản phẩm là giá khởi điểm của phiên nên không cho đổi khi phiên còn hiệu lực
        if (!productRepository.findProductIdsWithAuctionStatus(List.of(id), LIVE_AUCTION_STATUSES).isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is in an active auction and cannot be edited");
        }
        String description = validDescription(request.description());

        Long categoryId = PublicId.parse(PublicId.CATEGORY, request.categoryId());
        if (categoryId == null || categoryId < 1) {
            throw badRequest("Invalid categoryId");
        }
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Category not found"));
        // Giữ nguyên danh mục cũ thì được, kể cả khi danh mục đó đã ngừng hoạt động
        if (!categoryId.equals(product.getCategory().getCategoryId()) && !"ACTIVE".equalsIgnoreCase(category.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "Category is inactive");
        }

        // Sản phẩm có thể nằm ở nhiều kho: phần chênh lệch ghi vào dòng tồn kho đầu tiên
        Inventory first = mine.get(0);
        int otherQuantity = mine.stream().skip(1).mapToInt(i -> i.getTotalQuantity() == null ? 0 : i.getTotalQuantity()).sum();
        int firstQuantity = request.totalQuantity() - otherQuantity;
        int reserved = first.getReservedQuantity() == null ? 0 : first.getReservedQuantity();
        if (firstQuantity < reserved) {
            throw new ApiException(HttpStatus.CONFLICT, "Quantity cannot be lower than reserved inventory");
        }

        product.setCategory(category);
        product.setProductName(request.productName().trim());
        product.setProductCondition(blankToNull(request.productCondition()));
        product.setProductBranch(blankToNull(request.productBranch()));
        product.setDescription(description);
        product.setPrice(request.price());
        first.setTotalQuantity(firstQuantity);

        return new CreateProductResponse(
                String.valueOf(product.getProductId()),
                PublicId.format(PublicId.CATEGORY, category.getCategoryId()),
                product.getProductName(),
                product.getDescription(),
                product.getPrice(),
                product.getStatus(),
                product.getCreatedAt(),
                String.valueOf(first.getInventoryId()),
                first.getWarehouse().getWarehouseId(),
                first.getSku(),
                request.totalQuantity(),
                null);
    }

    // ------------------------------------------------------------------ Act-04

    @Override
    @Transactional
    public DeleteProductResponse deleteProduct(Long userId, Long productId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product not found"));

        List<Inventory> mine = inventoryRepository.findByUserUserIdAndProductProductId(userId, productId);
        if (mine.isEmpty()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You do not own this product");
        }
        if (mine.stream().anyMatch(i -> i.getReservedQuantity() != null && i.getReservedQuantity() > 0)) {
            throw new ApiException(HttpStatus.CONFLICT, "Product has reserved inventory");
        }
        if (productRepository.countAuctions(productId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is used in an auction");
        }
        if (productRepository.countOrderLines(productId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is in an order");
        }
        if (productRepository.countCartLines(productId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is in a cart");
        }
        if (productRepository.countCampaignLines(productId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Product is in a campaign");
        }

        inventoryRepository.deleteAll(mine);
        // Chỉ xoá hẳn sản phẩm khi không còn dòng tồn kho nào khác trỏ tới (tránh lỗi FK).
        // Ảnh sản phẩm (product_image) tự xoá theo ON DELETE CASCADE ở database.
        if (!inventoryRepository.existsByProductProductId(productId)) {
            productRepository.delete(product);
        }
        return new DeleteProductResponse("Product deleted", String.valueOf(productId));
    }

    // ------------------------------------------------------------------ helpers

    /** Mô tả bắt buộc, dài 25-250 ký tự sau khi bỏ khoảng trắng hai đầu. */
    private static String validDescription(String description) {
        String trimmed = description == null ? "" : description.trim();
        if (trimmed.length() < DESCRIPTION_MIN || trimmed.length() > DESCRIPTION_MAX) {
            throw badRequest("Description must be " + DESCRIPTION_MIN + " to " + DESCRIPTION_MAX + " characters");
        }
        return trimmed;
    }

    private Warehouse resolveWarehouse(Long warehouseId) {
        if (warehouseId != null) {
            return warehouseRepository.findById(warehouseId)
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Warehouse not found"));
        }
        return warehouseRepository.findFirstByOrderByWarehouseIdAsc()
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "No warehouse is available"));
    }

    private static Sort.Direction parseDirection(String order) {
        if (!isPresent(order)) {
            return Sort.Direction.DESC;
        }
        return switch (order.trim().toLowerCase(Locale.ROOT)) {
            case "desc" -> Sort.Direction.DESC;
            case "asc" -> Sort.Direction.ASC;
            default -> throw badRequest("Invalid order (asc or desc)");
        };
    }

    /** "" = không lọc. */
    private static String parseStatus(String status) {
        if (!isPresent(status)) {
            return "";
        }
        String normalized = status.trim().toUpperCase(Locale.ROOT);
        if (!PRODUCT_STATUSES.contains(normalized)) {
            throw badRequest("Invalid status (DRAFT, ACTIVE or INACTIVE)");
        }
        return normalized;
    }

    /** 0 = không lọc (id trong DB bắt đầu từ 1). */
    private static long parseCategoryId(String categoryId) {
        if (!isPresent(categoryId)) {
            return 0L;
        }
        // Nhận "CAT-001" (như category_list trả về) hoặc "1".
        Long id = PublicId.parse(PublicId.CATEGORY, categoryId);
        if (id == null || id < 1) {
            throw badRequest("Invalid categoryId");
        }
        return id;
    }

    /** Pattern LIKE đã lower-case; escape '!' '%' '_' để người dùng gõ ký tự đặc biệt vẫn tìm đúng nghĩa đen. */
    static String likePattern(String keyword) {
        if (!isPresent(keyword)) {
            return "%";
        }
        String escaped = keyword.trim().toLowerCase(Locale.ROOT)
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
        return "%" + escaped + "%";
    }

    private static boolean isPresent(String value) {
        return value != null && !value.isBlank();
    }

    private static String blankToNull(String value) {
        return isPresent(value) ? value.trim() : null;
    }

    private static ApiException badRequest(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }
}
