package com.nexus.backend.product;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

import com.nexus.backend.category.entity.Category;
import com.nexus.backend.common.config.StorageProperties;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.inventory.entity.Inventory;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.product.entity.Product;
import com.nexus.backend.product.enums.ReviewStatus;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import com.nexus.backend.product.service.impl.ProductImageServiceImpl;
import com.nexus.backend.product.service.impl.ProductServiceImpl;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

/**
 * BR-MOD-01 / AC-02: mỗi trạng thái duyệt -> người mua (không phải chủ) thấy hay không thấy sản phẩm
 * ở chi tiết công khai và ảnh công khai. Chủ sản phẩm vẫn xem được mọi trạng thái.
 */
@ExtendWith(MockitoExtension.class)
class ProductPublicVisibilityTest {

    private static final long PRODUCT_ID = 7L;
    private static final long OWNER_ID = 100L;
    private static final long BUYER_ID = 200L;

    @Mock
    private ProductRepository productRepository;
    @Mock
    private ProductImageRepository productImageRepository;
    @Mock
    private InventoryRepository inventoryRepository;

    private ProductServiceImpl productService;
    private ProductImageServiceImpl imageService;

    @BeforeEach
    void setUp() {
        productService = new ProductServiceImpl(productRepository, productImageRepository, inventoryRepository);
        imageService = new ProductImageServiceImpl(productRepository, productImageRepository, inventoryRepository,
                new StorageProperties("images", "/images", "http://localhost"));

        // Người mua không sở hữu sản phẩm; chủ sở hữu có 1 dòng tồn kho.
        lenient().when(inventoryRepository.findByUserUserIdAndProductProductId(BUYER_ID, PRODUCT_ID)).thenReturn(List.of());
        lenient().when(inventoryRepository.existsByUserUserIdAndProductProductId(BUYER_ID, PRODUCT_ID)).thenReturn(false);
        Inventory inv = new Inventory();
        inv.setTotalQuantity(1);
        lenient().when(inventoryRepository.findByUserUserIdAndProductProductId(OWNER_ID, PRODUCT_ID)).thenReturn(List.of(inv));
        lenient().when(inventoryRepository.existsByUserUserIdAndProductProductId(OWNER_ID, PRODUCT_ID)).thenReturn(true);
        lenient().when(productImageRepository.findByProductIds(anyCollection())).thenReturn(Collections.emptyList());
        lenient().when(productRepository.hasPublicAuction(anyLong())).thenReturn(false);
        lenient().when(productRepository.findProductIdsWithAuctionStatus(anyCollection(), anyCollection())).thenReturn(List.of());
    }

    private Product product(ReviewStatus reviewStatus, String status) {
        Product p = new Product();
        p.setProductId(PRODUCT_ID);
        p.setProductName("Rolex");
        p.setPrice(BigDecimal.valueOf(1_000_000));
        p.setStatus(status);
        p.setReviewStatus(reviewStatus);
        p.setCreatedAt(OffsetDateTime.now());
        Category c = new Category();
        c.setCategoryId(1L);
        c.setCategoryName("Watches");
        p.setCategory(c);
        when(productRepository.findById(PRODUCT_ID)).thenReturn(Optional.of(p));
        return p;
    }

    private static String publicId() {
        return PublicId.format(PublicId.PRODUCT, PRODUCT_ID);
    }

    // ------------------------------------------------------------ chi tiết công khai

    @Test
    @DisplayName("AC-02: chi tiết công khai — APPROVED + ACTIVE thấy được")
    void detail_approved_visible() {
        product(ReviewStatus.APPROVED, "ACTIVE");
        assertNotNull(productService.getProductDetail(BUYER_ID, publicId()));
    }

    @Test
    @DisplayName("AC-02: chi tiết công khai — DRAFT / PENDING_REVIEW / REJECTED trả 404 cho người mua")
    void detail_notApproved_hiddenFromBuyer() {
        for (ReviewStatus rs : List.of(ReviewStatus.DRAFT, ReviewStatus.PENDING_REVIEW, ReviewStatus.REJECTED)) {
            product(rs, "ACTIVE");
            ApiException ex = assertThrows(ApiException.class,
                    () -> productService.getProductDetail(BUYER_ID, publicId()), rs.name());
            assertEquals(HttpStatus.NOT_FOUND, ex.getStatus(), rs.name());
        }
    }

    @Test
    @DisplayName("AC-02: khách chưa đăng nhập không thấy sản phẩm chưa duyệt, dù có phiên đấu giá công khai")
    void detail_notApproved_hiddenFromAnonymousEvenWithPublicAuction() {
        product(ReviewStatus.DRAFT, "ACTIVE");
        lenient().when(productRepository.hasPublicAuction(PRODUCT_ID)).thenReturn(true); // không được gọi tới vì chưa duyệt
        ApiException ex = assertThrows(ApiException.class, () -> productService.getProductDetail(publicId()));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }

    @Test
    @DisplayName("Chi tiết: APPROVED nhưng không ACTIVE và không có phiên công khai vẫn là 404 (hành vi cũ giữ nguyên)")
    void detail_approvedButInactive_hidden() {
        product(ReviewStatus.APPROVED, "INACTIVE");
        ApiException ex = assertThrows(ApiException.class, () -> productService.getProductDetail(BUYER_ID, publicId()));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }

    @Test
    @DisplayName("Chi tiết: chủ sản phẩm xem được cả DRAFT, PENDING_REVIEW, REJECTED")
    void detail_ownerSeesEveryReviewStatus() {
        for (ReviewStatus rs : ReviewStatus.values()) {
            product(rs, "ACTIVE");
            assertNotNull(productService.getProductDetail(OWNER_ID, publicId()), rs.name());
        }
    }

    // ------------------------------------------------------------ ảnh công khai

    @Test
    @DisplayName("AC-02: ảnh công khai — APPROVED + ACTIVE thấy được")
    void images_approved_visible() {
        product(ReviewStatus.APPROVED, "ACTIVE");
        assertNotNull(imageService.listImages(BUYER_ID, PRODUCT_ID));
    }

    @Test
    @DisplayName("AC-02: ảnh công khai — DRAFT / PENDING_REVIEW / REJECTED trả 404 cho người không phải chủ")
    void images_notApproved_hiddenFromBuyer() {
        for (ReviewStatus rs : List.of(ReviewStatus.DRAFT, ReviewStatus.PENDING_REVIEW, ReviewStatus.REJECTED)) {
            product(rs, "ACTIVE");
            ApiException ex = assertThrows(ApiException.class,
                    () -> imageService.listImages(BUYER_ID, PRODUCT_ID), rs.name());
            assertEquals(HttpStatus.NOT_FOUND, ex.getStatus(), rs.name());
        }
    }

    @Test
    @DisplayName("Ảnh: chủ sản phẩm vẫn xem được ảnh ở mọi trạng thái duyệt")
    void images_ownerSeesEveryReviewStatus() {
        for (ReviewStatus rs : ReviewStatus.values()) {
            product(rs, "ACTIVE");
            assertNotNull(imageService.listImages(OWNER_ID, PRODUCT_ID), rs.name());
        }
    }
}
