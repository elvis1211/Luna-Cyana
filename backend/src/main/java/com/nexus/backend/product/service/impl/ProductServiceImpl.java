package com.nexus.backend.product.service.impl;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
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

    private final ProductRepository productRepository;
    private final ProductImageRepository productImageRepository;

    public ProductServiceImpl(ProductRepository productRepository,
                              ProductImageRepository productImageRepository) {
        this.productRepository = productRepository;
        this.productImageRepository = productImageRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public ProductDetailResponse getProductDetail(String productId) {
        Long id = PublicId.parse(PublicId.PRODUCT, productId);
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid productId");
        }
        Product p = productRepository.findById(id)
                .filter(x -> PRODUCT_ACTIVE.equals(x.getStatus()) || productRepository.hasPublicAuction(id))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Product does not exist or is no longer on sale"));

        AtomicInteger n = new AtomicInteger();
        List<ProductDetailResponse.Image> images = productImageRepository.findByProductIds(List.of(id)).stream()
                .map(img -> new ProductDetailResponse.Image(
                        img.getImageUrl(),
                        String.format(Locale.ROOT, "Archive view %02d", n.incrementAndGet()))) // DB chưa có cột caption
                .toList();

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
                images);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
