package com.nexus.backend.product.repository;

import com.nexus.backend.product.entity.ProductImage;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductImageRepository extends JpaRepository<ProductImage, Long> {
    interface StoredImageProduct {
        Long getProductId();

        String getReviewStatus();
    }

    @Query(value = """
            select exists (
                select 1 from ops.staff_task
                where queue = 'REVIEW' and task_type = 'PRODUCT_REVIEW' and ref_type = 'PRODUCT'
                    and ref_id = :productId and assignee_id = :userId and status = 'IN_PROGRESS'
                    and lease_expires_at > clock_timestamp()
            )
            """, nativeQuery = true)
    boolean hasActiveProductReviewLease(@Param("userId") Long userId, @Param("productId") Long productId);

    /**
     * Ảnh mới chỉ có trong một yêu cầu sửa sản phẩm đang chờ duyệt (catalog.product_revision.payload.imageUrls),
     * chưa vào product_image vì chưa duyệt. Trả [revision_id, product_id] để kiểm tra quyền xem.
     */
    @Query(value = """
            select r.revision_id, r.product_id from catalog.product_revision r
            where r.status = 'PENDING_REVIEW'
              and exists (select 1 from jsonb_array_elements_text(coalesce(r.payload -> 'imageUrls', '[]'::jsonb)) u
                          where lower(split_part(split_part(u, '?', 1), '#', 1)) like :pathSuffix escape '!'
                             or lower(split_part(split_part(u, '?', 1), '#', 1)) like :encodedSuffix escape '!')
            """, nativeQuery = true)
    List<Object[]> findPendingRevisionsByImagePath(@Param("pathSuffix") String pathSuffix, @Param("encodedSuffix") String encodedSuffix);

    /** Người duyệt đang giữ task duyệt yêu cầu sửa này (còn hạn giữ) */
    @Query(value = """
            select exists (
                select 1 from ops.staff_task
                where queue = 'REVIEW' and task_type = 'PRODUCT_REVISION_REVIEW' and ref_type = 'PRODUCT_REVISION'
                    and ref_id = :revisionId and assignee_id = :userId and status = 'IN_PROGRESS'
                    and lease_expires_at > clock_timestamp()
            )
            """, nativeQuery = true)
    boolean hasActiveRevisionReviewLease(@Param("userId") Long userId, @Param("revisionId") Long revisionId);

    @Query(value = """
            select distinct p.product_id as "productId", p.review_status as "reviewStatus"
            from catalog.product_image i join catalog.product p on p.product_id = i.product_id
            where lower(split_part(split_part(i.image_url, '?', 1), '#', 1)) like :pathSuffix escape '!'
               or lower(split_part(split_part(i.image_url, '?', 1), '#', 1)) like :encodedSuffix escape '!'
            """, nativeQuery = true)
    List<StoredImageProduct> findProductsByStoredImagePath(@Param("pathSuffix") String pathSuffix,
                                                          @Param("encodedSuffix") String encodedSuffix);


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

        /** Ảnh của các sản phẩm, ảnh chính (is_primary) đứng trước -> lấy phần tử đầu tiên của mỗi product là ảnh đại diện. */
    @Query("""
            select i from ProductImage i
            where i.product.productId in :productIds
            order by i.isPrimary desc, i.displayOrder asc, i.imageId asc
            """)
    List<ProductImage> findByProductIds(@Param("productIds") Collection<Long> productIds);

    /** Số ảnh hiện có của sản phẩm (để chặn vượt tối đa 5 ảnh/sản phẩm). */
    long countByProductProductId(Long productId);

    /** Sản phẩm đã có ảnh chính chưa (để quyết định ảnh đầu tiên của lần upload mới có là ảnh chính không). */
    @Query("select count(pi) > 0 from ProductImage pi where pi.product.productId = :productId and pi.isPrimary = true")
    boolean hasPrimaryImage(@Param("productId") Long productId);

    /** display_order lớn nhất hiện có của sản phẩm (0 nếu chưa có ảnh) — ảnh mới được nối tiếp phía sau. */
    @Query("select coalesce(max(pi.displayOrder), 0) from ProductImage pi where pi.product.productId = :productId")
    int findMaxDisplayOrder(@Param("productId") Long productId);

}
