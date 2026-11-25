package com.nexus.backend.product.service.impl;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.inventory.entity.Inventory;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.product.dto.request.ProductListFilter;
import com.nexus.backend.product.dto.response.ProductDetailResponse;
import com.nexus.backend.product.dto.response.ProductListResponse;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import com.nexus.backend.product.service.ProductService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductServiceImpl implements ProductService {

    private static final String PRODUCT_ACTIVE = "ACTIVE";
    private static final String CURRENCY = "VND";
    private static final BigDecimal MAX_PRODUCT_PRICE = new BigDecimal("9999999999999999.99");
    /** Phiên đấu giá còn "sống" -> hasActiveAuction = true (giống SellerInventoryServiceImpl). */
    private static final List<String> LIVE_AUCTION_STATUSES = List.of("PENDING_REVIEW", "SCHEDULED", "ACTIVE");

    private final ProductRepository productRepository;
    private final ProductImageRepository productImageRepository;
    private final InventoryRepository inventoryRepository;

    public ProductServiceImpl(ProductRepository productRepository,
                              ProductImageRepository productImageRepository,
                              InventoryRepository inventoryRepository) {
        this.productRepository = productRepository;
        this.productImageRepository = productImageRepository;
        this.inventoryRepository = inventoryRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public ProductListResponse listPublicProducts(ProductListFilter filter) {
        int page = filter.page() == null ? 1 : filter.page();
        int size = filter.size() == null ? 20 : filter.size();
        if (page < 1 || size < 1 || size > 100) {
            throw badListFilter("Invalid page or size");
        }

        // Nhiều danh mục cách nhau bằng dấu phẩy: sản phẩm thuộc bất kỳ danh mục nào trong danh sách
        List<Long> categoryIds = new java.util.ArrayList<>();
        if (blankToNull(filter.categoryId()) != null) {
            for (String raw : filter.categoryId().split(",")) {
                if (raw.isBlank()) {
                    continue;
                }
                Long id = PublicId.parse(PublicId.CATEGORY, raw.trim());
                if (id == null || id < 1) {
                    throw badListFilter("Invalid categoryId");
                }
                categoryIds.add(id);
            }
        }
        long sellerId = 0L;
        if (blankToNull(filter.sellerId()) != null) {
            Long parsed = PublicId.parse(PublicId.USER, filter.sellerId().trim());
            if (parsed == null || parsed < 1) {
                throw badListFilter("Invalid sellerId");
            }
            sellerId = parsed;
        }
        boolean anyCategory = categoryIds.isEmpty();
        if (anyCategory) {
            categoryIds.add(0L); // IN () rỗng không hợp lệ trong SQL; giá trị này bị bỏ qua vì anyCategory = true
        }
        String status = blankToNull(filter.status());
        if (status != null) {
            status = status.toUpperCase(Locale.ROOT);
            if (!List.of("DRAFT", "ACTIVE", "INACTIVE").contains(status)) {
                throw badListFilter("Invalid status");
            }
        }
        BigDecimal minPrice = filter.minPrice() == null ? BigDecimal.ZERO : filter.minPrice();
        BigDecimal maxPrice = filter.maxPrice() == null ? MAX_PRODUCT_PRICE : filter.maxPrice();
        if (minPrice.signum() < 0 || maxPrice.compareTo(minPrice) < 0) {
            throw badListFilter("Invalid price range");
        }
        String sortBy = blankToNull(filter.sortBy());
        if (sortBy == null) {
            sortBy = "createdAt";
        } else if (!List.of("createdAt", "price", "productName").contains(sortBy)) {
            throw badListFilter("Invalid sortBy");
        }
        String order = blankToNull(filter.order());
        Sort.Direction direction = order == null ? Sort.Direction.DESC : Sort.Direction.fromOptionalString(order)
                .orElseThrow(() -> badListFilter("Invalid order"));
        Sort sort = Sort.by(direction, sortBy).and(Sort.by(direction, "productId"));
        String keyword = blankToNull(filter.keyword());
        String pattern = keyword == null ? "%" : "%"
                + keyword.toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";

        Page<Product> result = productRepository.searchPublicProducts(
                pattern, anyCategory, categoryIds, sellerId, status == null ? "" : status, minPrice, maxPrice,
                PageRequest.of(page - 1, size, sort));
        var covers = new java.util.HashMap<Long, String>();
        if (!result.isEmpty()) {
            // Repository orders primary images first; fetch the whole page in one query.
            var productIds = result.stream().map(Product::getProductId).toList();
            for (var image : productImageRepository.findByProductIds(productIds)) {
                covers.putIfAbsent(image.getProduct().getProductId(), image.getImageUrl());
            }
        }
        java.util.Map<Long, Long> stock = available(result.stream().map(Product::getProductId).toList());
        List<ProductListResponse.Item> items = result.stream().map(p -> new ProductListResponse.Item(
                PublicId.format(PublicId.PRODUCT, p.getProductId()),
                PublicId.format(PublicId.CATEGORY, p.getCategory().getCategoryId()),
                null, p.getProductName(), p.getDescription(), p.getPrice(), CURRENCY, p.getStatus(),
                p.getCreatedAt().toInstant(), covers.get(p.getProductId()), stock.getOrDefault(p.getProductId(), 0L))).toList();
        return new ProductListResponse(page, size, result.getTotalElements(), items);
    }

    /** Số còn bán được theo sản phẩm (cùng công thức với lúc đặt mua: DirectOrderRepository.available) */
    private java.util.Map<Long, Long> available(List<Long> ids) {
        java.util.Map<Long, Long> out = new java.util.HashMap<>();
        if (!ids.isEmpty()) {
            for (Object[] row : productRepository.availableQuantities(ids)) {
                out.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
            }
        }
        return out;
    }

    private static ApiException badListFilter(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }

    /** Hàm cũ (trang lot của người mua) — giữ nguyên hành vi, không có thông tin người xem. */
    @Override
    public ProductDetailResponse getProductDetail(String productId) {
        return getProductDetail(null, productId);
    }

    @Override
    @Transactional(readOnly = true)
    public ProductDetailResponse getProductDetail(Long userId, String productId) {
        Long id = PublicId.parse(PublicId.PRODUCT, productId);
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid productId");
        }
        // Chủ sản phẩm = seller có dòng tồn kho cho sản phẩm này (bảng product không có cột owner).
        List<Inventory> mine = userId == null
                ? List.of()
                : inventoryRepository.findByUserUserIdAndProductProductId(userId, id);
        boolean owner = !mine.isEmpty();

        Product p = productRepository.findById(id)
                // Người không phải chủ chỉ thấy sản phẩm đã duyệt (review_status = APPROVED, BR-MOD-01); chủ xem được mọi trạng thái.
                .filter(x -> owner
                        || (x.isApproved()
                                && (PRODUCT_ACTIVE.equals(x.getStatus()) || productRepository.hasPublicAuction(id))))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product does not exist or is no longer on sale"));

        AtomicInteger n = new AtomicInteger();
        List<ProductDetailResponse.Image> images = productImageRepository.findByProductIds(List.of(id)).stream()
                .map(img -> new ProductDetailResponse.Image(
                        img.getImageUrl(),
                        String.format(Locale.ROOT, "Archive view %02d", n.incrementAndGet()))) // DB chưa có cột caption
                .toList();

        Integer totalQuantity = null;
        Boolean hasActiveAuction = null;
        String reviewStatus = null;
        String rejectReason = null;
        String salesChannel = null;
        String serialNumber = null;
        if (owner) {
            reviewStatus = p.getReviewStatus() == null ? null : p.getReviewStatus().name();
            rejectReason = p.getRejectReason();
            salesChannel = p.getSalesChannel() == null ? null : p.getSalesChannel().name();
            serialNumber = p.getSerialNumber();
            totalQuantity = mine.stream()
                    .mapToInt(i -> i.getTotalQuantity() == null ? 0 : i.getTotalQuantity())
                    .sum();
            hasActiveAuction = !productRepository.findProductIdsWithAuctionStatus(List.of(id), LIVE_AUCTION_STATUSES)
                    .isEmpty();
        }

        String sellerId = inventoryRepository.findByProductWithWarehouse(id).stream().findFirst()
                .map(inv -> PublicId.format(PublicId.USER, inv.getUser().getUserId()))
                .orElse(null);
        return new ProductDetailResponse(
                PublicId.format(PublicId.PRODUCT, p.getProductId()),
                PublicId.format(PublicId.CATEGORY, p.getCategory().getCategoryId()),
                null, // chưa có liên kết discount trên product
                p.getProductName(),
                p.getDescription(),
                p.getPrice(),
                CURRENCY,
                p.getCategory().getCategoryName(),
                p.getStatus(),
                p.getCreatedAt().toInstant(),
                blankToNull(p.getProductBranch()),
                blankToNull(p.getProductCondition()),
                images,
                totalQuantity,
                hasActiveAuction,
                reviewStatus,
                rejectReason,
                salesChannel,
                serialNumber,
                sellerId,
                available(List.of(id)).getOrDefault(id, 0L));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
