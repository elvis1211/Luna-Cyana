package com.nexus.backend.product.repository;

import com.nexus.backend.product.entity.Product;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductRepository extends JpaRepository<Product, Long> {

    /** Khoá dòng sản phẩm tới hết transaction: hai lần nộp duyệt đồng thời được xếp hàng, lần sau thấy trạng thái mới (409). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Product p where p.productId = :productId")
    Optional<Product> findByIdForUpdate(@Param("productId") Long productId);

    String PUBLIC_PRODUCT_FILTER = """
            where p.reviewStatus = com.nexus.backend.product.enums.ReviewStatus.APPROVED
              and (lower(p.productName) like :pattern escape '!'
                   or lower(coalesce(p.description, '')) like :pattern escape '!'
                   or lower(coalesce(p.productBranch, '')) like :pattern escape '!'
                   or lower(c.categoryName) like :pattern escape '!')
              and (:categoryId = 0L or c.categoryId = :categoryId)
              and (:status = '' or p.status = :status)
              and p.price >= :minPrice
              and p.price <= :maxPrice
            """;

    @Query(value = "select p from Product p join fetch p.category c " + PUBLIC_PRODUCT_FILTER,
            countQuery = "select count(p) from Product p join p.category c " + PUBLIC_PRODUCT_FILTER)
    Page<Product> searchPublicProducts(@Param("pattern") String pattern,
                                       @Param("categoryId") long categoryId,
                                       @Param("status") String status,
                                       @Param("minPrice") BigDecimal minPrice,
                                       @Param("maxPrice") BigDecimal maxPrice,
                                       Pageable pageable);


    /**
     * Điều kiện lọc "sản phẩm của seller": bảng product không có cột chủ sở hữu, nên sản phẩm thuộc về
     * seller khi seller đó có ít nhất một dòng trong catalog.inventory.
     * - :pattern  đã lower-case và escape bằng '!' (xem SellerInventoryServiceImpl.likePattern); "%" = không tìm kiếm.
     * - :categoryId = 0 và :status = '' nghĩa là không lọc (tránh truyền null vào PostgreSQL).
     */
    String SELLER_PRODUCT_FILTER = """
            where exists (select 1 from Inventory i where i.product = p and i.user.userId = :userId)
              and (lower(p.productName) like :pattern escape '!'
                   or lower(coalesce(p.productBranch, '')) like :pattern escape '!'
                   or lower(c.categoryName) like :pattern escape '!')
              and (:categoryId = 0L or c.categoryId = :categoryId)
              and (:status = '' or p.status = :status)
            """;

    @Query(value = "select p from Product p join fetch p.category c " + SELLER_PRODUCT_FILTER,
            countQuery = "select count(p) from Product p join p.category c " + SELLER_PRODUCT_FILTER)
    Page<Product> searchSellerProducts(@Param("userId") Long userId,
                                       @Param("pattern") String pattern,
                                       @Param("categoryId") long categoryId,
                                       @Param("status") String status,
                                       Pageable pageable);

    /** Id các sản phẩm (trong danh sách truyền vào) đang có phiên đấu giá ở một trong các trạng thái cho trước. */
    @Query("""
            select distinct a.product.productId
            from Auction a
            where a.product.productId in :productIds and a.status in :statuses
            """)
    List<Long> findProductIdsWithAuctionStatus(@Param("productIds") Collection<Long> productIds,
                                               @Param("statuses") Collection<String> statuses);

    // Các bảng đang tham chiếu product (FK không cascade) — dùng để chặn xoá, trả 409 thay vì lỗi FK.
    @Query("select count(a) from Auction a where a.product.productId = :productId")
    long countAuctions(@Param("productId") Long productId);

    @Query("select count(op) from OrderProduct op where op.product.productId = :productId")
    long countOrderLines(@Param("productId") Long productId);

    @Query("select count(cp) from CartProduct cp where cp.product.productId = :productId")
    long countCartLines(@Param("productId") Long productId);

    @Query("select count(cmp) from CampaignProduct cmp where cmp.product.productId = :productId")
    long countCampaignLines(@Param("productId") Long productId);

    /** Sản phẩm có phiên đấu giá công khai (đã lên lịch / đang chạy / đã kết thúc) — người mua được xem chi tiết. */
    @Query("""
            select count(a) > 0 from Auction a
            where a.product.productId = :productId and a.status in ('SCHEDULED', 'ACTIVE', 'ENDED')
            """)
    boolean hasPublicAuction(@Param("productId") Long productId);
}
