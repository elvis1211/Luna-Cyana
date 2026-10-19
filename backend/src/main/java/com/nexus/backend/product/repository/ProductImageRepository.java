package com.nexus.backend.product.repository;

import com.nexus.backend.entity.ProductImage;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductImageRepository extends JpaRepository<ProductImage, Long> {

    /** Ảnh của các sản phẩm, ảnh chính (is_primary) đứng trước -> lấy phần tử đầu tiên của mỗi product là ảnh đại diện. */
    @Query("""
            select i from ProductImage i
            where i.product.productId in :productIds
            order by i.isPrimary desc, i.displayOrder asc, i.imageId asc
            """)
    List<ProductImage> findByProductIds(@Param("productIds") Collection<Long> productIds);
}
