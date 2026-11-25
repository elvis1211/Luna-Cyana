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
              and p.salesChannel = com.nexus.backend.product.enums.SalesChannel.DIRECT_SALE
              and p.status = 'ACTIVE'
              and (lower(p.productName) like :pattern escape '!'
                   or lower(coalesce(p.description, '')) like :pattern escape '!'
                   or lower(coalesce(p.productBranch, '')) like :pattern escape '!'
                   or lower(c.categoryName) like :pattern escape '!')
              and (:anyCategory = true or c.categoryId in :categoryIds)
              and (:sellerId = 0L or exists (select 1 from Inventory inv where inv.product = p and inv.user.userId = :sellerId))
              and exists (select 1 from Inventory st where st.product = p
                          and st.totalQuantity - st.reservedQuantity - st.unavailableQuantity > 0)
              and (:status = '' or p.status = :status)
              and p.price >= :minPrice
              and p.price <= :maxPrice
            """;

    /** Số còn bán được của từng sản phẩm (tổng - đang giữ cho đơn chờ thanh toán - không bán được), dòng [product_id, số] */
    @Query(value = """
            select i.product_id, sum(greatest(i.total_quantity - i.reserved_quantity - i.unavailable_quantity, 0))
            from catalog.inventory i where i.product_id in (:ids) group by i.product_id""", nativeQuery = true)
    List<Object[]> availableQuantities(@Param("ids") java.util.Collection<Long> ids);

    @Query(value = "select p from Product p join fetch p.category c " + PUBLIC_PRODUCT_FILTER,
            countQuery = "select count(p) from Product p join p.category c " + PUBLIC_PRODUCT_FILTER)
    Page<Product> searchPublicProducts(@Param("pattern") String pattern,
                                       @Param("anyCategory") boolean anyCategory,
                                       @Param("categoryIds") List<Long> categoryIds,
                                       @Param("sellerId") long sellerId,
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
              and (:channelFilter = false or p.salesChannel in :channels)
              and (:reviewFilter = false or p.reviewStatus in :reviews)
            """;

    /**
     * Tồn kho của seller cho sản phẩm (tổng các dòng inventory của chính seller đó) — dùng để sắp xếp theo tồn kho.
     * Phải khớp cách tính quantities trong SellerInventoryServiceImpl.listMyProducts.
     */
    String SELLER_QUANTITY = """
            (select coalesce(sum(coalesce(iq.totalQuantity, 0)), 0) from Inventory iq
              where iq.product = p and iq.user.userId = :userId)
            """;

    /**
     * :channelFilter / :reviewFilter = false nghĩa là không lọc (khi đó :channels / :reviews vẫn phải khác rỗng —
     * truyền toàn bộ giá trị enum — để không đưa tập rỗng/null vào PostgreSQL). Sản phẩm cũ có sales_channel NULL
     * chỉ hiện khi không lọc kênh.
     */
    @Query(value = "select p from Product p join fetch p.category c " + SELLER_PRODUCT_FILTER,
            countQuery = "select count(p) from Product p join p.category c " + SELLER_PRODUCT_FILTER)
    Page<Product> searchSellerProducts(@Param("userId") Long userId,
                                       @Param("pattern") String pattern,
                                       @Param("categoryId") long categoryId,
                                       @Param("status") String status,
                                       @Param("channelFilter") boolean channelFilter,
                                       @Param("channels") Collection<com.nexus.backend.product.enums.SalesChannel> channels,
                                       @Param("reviewFilter") boolean reviewFilter,
                                       @Param("reviews") Collection<com.nexus.backend.product.enums.ReviewStatus> reviews,
                                       Pageable pageable);

    /** Cùng bộ lọc với searchSellerProducts nhưng sắp theo tồn kho tăng dần (productId làm khoá phụ). */
    @Query(value = "select p from Product p join fetch p.category c " + SELLER_PRODUCT_FILTER
            + " order by " + SELLER_QUANTITY + " asc, p.productId asc",
            countQuery = "select count(p) from Product p join p.category c " + SELLER_PRODUCT_FILTER)
    Page<Product> searchSellerProductsByQuantityAsc(@Param("userId") Long userId,
                                       @Param("pattern") String pattern,
                                       @Param("categoryId") long categoryId,
                                       @Param("status") String status,
                                       @Param("channelFilter") boolean channelFilter,
                                       @Param("channels") Collection<com.nexus.backend.product.enums.SalesChannel> channels,
                                       @Param("reviewFilter") boolean reviewFilter,
                                       @Param("reviews") Collection<com.nexus.backend.product.enums.ReviewStatus> reviews,
                                       Pageable pageable);

    /** Như trên nhưng giảm dần. */
    @Query(value = "select p from Product p join fetch p.category c " + SELLER_PRODUCT_FILTER
            + " order by " + SELLER_QUANTITY + " desc, p.productId desc",
            countQuery = "select count(p) from Product p join p.category c " + SELLER_PRODUCT_FILTER)
    Page<Product> searchSellerProductsByQuantityDesc(@Param("userId") Long userId,
                                       @Param("pattern") String pattern,
                                       @Param("categoryId") long categoryId,
                                       @Param("status") String status,
                                       @Param("channelFilter") boolean channelFilter,
                                       @Param("channels") Collection<com.nexus.backend.product.enums.SalesChannel> channels,
                                       @Param("reviewFilter") boolean reviewFilter,
                                       @Param("reviews") Collection<com.nexus.backend.product.enums.ReviewStatus> reviews,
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

    /**
     * Hàng ký gửi đang có yêu cầu dịch vụ chạy (thẩm định, đã gửi/đồng ý báo giá, đã trả phí, đang gửi kho, đã nhận kho,
     * đã xếp lịch, hoặc UNSOLD đang chờ tái đấu giá): khoá mọi chỉnh sửa (đặc tả v0.8 mục 3.4, BR-MOD-04).
     */
    @Query(value = """
            select exists (select 1 from ops.consignment c where c.product_id = :productId
                           and (c.status not in ('WITHDRAWN', 'REJECTED', 'UNSOLD', 'NOT_COMPLETED', 'CLOSED')
                                or (c.status in ('UNSOLD', 'NOT_COMPLETED') and c.relist_request is not null)))
            """, nativeQuery = true)
    boolean hasActiveConsignment(@Param("productId") Long productId);
}
