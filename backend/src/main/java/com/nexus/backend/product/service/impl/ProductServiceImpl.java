package com.nexus.backend.product.service.impl;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.inventory.entity.Inventory;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.product.dto.response.ProductDetailResponse;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import com.nexus.backend.product.service.ProductService;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductServiceImpl implements ProductService {

    private static final String PRODUCT_ACTIVE = "ACTIVE";
    private static final String CURRENCY = "VND";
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
        if (owner) {
            totalQuantity = mine.stream()
                    .mapToInt(i -> i.getTotalQuantity() == null ? 0 : i.getTotalQuantity())
                    .sum();
            hasActiveAuction = !productRepository.findProductIdsWithAuctionStatus(List.of(id), LIVE_AUCTION_STATUSES)
                    .isEmpty();
        }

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
                hasActiveAuction);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
