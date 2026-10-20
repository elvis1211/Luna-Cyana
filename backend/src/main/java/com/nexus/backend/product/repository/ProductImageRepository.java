package com.nexus.backend.product.repository;

import com.nexus.backend.entity.ProductImage;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductImageRepository extends JpaRepository<ProductImage, Long> {

    /** Cặp (productId, imageUrl). */
    interface PrimaryImageView {
        Long getProductId();

        String getImageUrl();
    }

    /** Ảnh chính của nhiều sản phẩm trong 1 query (tránh N+1); nếu có nhiều ảnh chính thì ảnh display_order nhỏ nhất đứng trước. */
    @Query("""
            select pi.product.productId as productId, pi.imageUrl as imageUrl
            from ProductImage pi
            where pi.product.productId in :productIds and pi.isPrimary = true
            order by pi.displayOrder, pi.imageId
            """)
    List<PrimaryImageView> findPrimaryImages(@Param("productIds") Collection<Long> productIds);
}
