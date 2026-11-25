package com.nexus.backend.auction.repository;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.bid.entity.Bid;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuctionRepository extends JpaRepository<Auction, Long>, AuctionListQueryRepository {

    /**
     * Khoá dòng auction (SELECT ... FOR UPDATE) để mọi thao tác đặt giá trên cùng một auction
     * được xử lý lần lượt — tránh 2 bid/auto-bid chạy đua làm sai giá hiện tại.
     * Chỉ gọi trong @Transactional.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Auction a where a.auctionId = :id")
    Optional<Auction> findByIdForUpdate(@Param("id") Long id);

    /** Id các auction đang ACTIVE nhưng đã quá giờ kết thúc — ứng viên để scheduler chốt phiên. */
    @Query("select a.auctionId from Auction a where a.status = 'ACTIVE' and a.endTime <= :now order by a.endTime")
    List<Long> findDueAuctionIds(@Param("now") OffsetDateTime now);

    /**
     * Mở các phiên SCHEDULED đã tới giờ bắt đầu (start_time <= now) -> ACTIVE. Trả về số phiên vừa mở.
     * Phiên nào lỡ luôn cả end_time (backend tắt lâu) cũng được mở, rồi AuctionCloseScheduler sẽ chốt ở lần quét kế tiếp.
     * Chỉ gọi trong @Transactional.
     */
    @Modifying
    @Query("update Auction a set a.status = 'ACTIVE' where a.status = 'SCHEDULED' and a.startTime <= :now")
    int openDueAuctions(@Param("now") OffsetDateTime now);

    /** Nạp nhiều auction kèm product + category trong 1 query (tránh N+1 khi dựng danh sách). */
    @Query("select a from Auction a join fetch a.product p join fetch p.category where a.auctionId in :ids")
    List<Auction> findAllWithProductByIdIn(@Param("ids") Collection<Long> ids);

    /** Trang chủ Buyer: các phiên đã chốt có giá búa, mới chốt trước (kèm product + category trong 1 query). */
    @Query("""
            select a from Auction a join fetch a.product p join fetch p.category
            where a.status = 'ENDED' and a.hammerPrice is not null
            order by coalesce(a.closedAt, a.endTime) desc, a.auctionId desc
            """)
    List<Auction> findRecentRealized(Pageable pageable);

    /** Trang chủ Buyer: tổng giá búa của các phiên đã chốt (0 nếu chưa có). */
    @Query("select coalesce(sum(a.hammerPrice), 0) from Auction a where a.status = 'ENDED' and a.hammerPrice is not null")
    BigDecimal sumRealizedHammer();

    /** Trang chủ Buyer: số phiên đã chốt có giá búa. */
    @Query("select count(a) from Auction a where a.status = 'ENDED' and a.hammerPrice is not null")
    long countRealized();

    /** Trang chủ Buyer: số người đã đặt ít nhất 1 bid hợp lệ. */
    @Query("select count(distinct b.user.userId) from Bid b where b.status = 'VALID'")
    long countDistinctBidders();

    // ----------------------------------------------------------------- Trending signals (V7)

    /** Ghi 1 lượt xem lot, bỏ qua nếu cùng user đã xem lot này trong {@code minutes} phút qua. Trả về 1 nếu có ghi, 0 nếu bỏ qua. */
    @Modifying
    @Query(value = """
            insert into auction.auction_view (auction_id, user_id)
            select cast(:auctionId as bigint), cast(:userId as bigint)
            where not exists (
                select 1 from auction.auction_view v
                where v.auction_id = :auctionId and v.user_id = :userId
                  and v.viewed_at > now() - (cast(:minutes as integer) * interval '1 minute'))
            """, nativeQuery = true)
    int recordViewIfNew(@Param("userId") Long userId, @Param("auctionId") Long auctionId, @Param("minutes") int minutes);

    /** Thêm auction vào watchlist; trả về 1 nếu thêm mới, 0 nếu đã có sẵn. */
    @Modifying
    @Query(value = "insert into trading.watchlist (user_id, auction_id) values (:userId, :auctionId) on conflict do nothing",
            nativeQuery = true)
    int addToWatchlist(@Param("userId") Long userId, @Param("auctionId") Long auctionId);

    /** Các phiên người dùng đang theo dõi, theo dõi gần nhất trước. */
    @Query(value = "select auction_id from trading.watchlist where user_id = :userId order by created_at desc", nativeQuery = true)
    java.util.List<Long> findWatchedAuctionIds(@Param("userId") Long userId);

    /** Bỏ auction khỏi watchlist; trả về 1 nếu đã xoá, 0 nếu không có trong watchlist. */
    @Modifying
    @Query(value = "delete from trading.watchlist where user_id = :userId and auction_id = :auctionId", nativeQuery = true)
    int removeFromWatchlist(@Param("userId") Long userId, @Param("auctionId") Long auctionId);

    // ----------------------------------------------------------------- Seller Auction

    /**
     * Điều kiện lọc "auction của seller": sản phẩm trong phiên thuộc về seller (có bản ghi trong catalog.inventory).
     * - :pattern đã lower-case và escape bằng '!' (xem SellerAuctionServiceImpl.likePattern); "%" = không lọc từ khoá.
     * - :status = '' nghĩa là không lọc theo status.
     * - :exactId = 0L nghĩa là không lọc theo ID chính xác.
     */
    String SELLER_AUCTION_FILTER = """
            where exists (select 1 from Inventory i where i.product = a.product and i.user.userId = :userId)
              and (:status = '' or a.status = :status)
              and (:pattern = '%' or (
                   (:exactId > 0L and a.auctionId = :exactId)
                   or lower(p.productName) like :pattern escape '!'
                   or lower(coalesce(p.productBranch, '')) like :pattern escape '!'
                   or lower(c.categoryName) like :pattern escape '!'
              ))
            """;

    @Query(value = "select a from Auction a join fetch a.product p join fetch p.category c " + SELLER_AUCTION_FILTER,
            countQuery = "select count(a) from Auction a join a.product p join p.category c " + SELLER_AUCTION_FILTER)
    Page<Auction> searchSellerAuctions(@Param("userId") Long userId,
                                       @Param("pattern") String pattern,
                                       @Param("exactId") long exactId,
                                       @Param("status") String status,
                                       Pageable pageable);

    /** Kiểm tra xem sản phẩm có nằm trong inventory của seller hay không. */
    @Query("select count(i) from Inventory i where i.product.productId = :productId and i.user.userId = :userId")
    long countInventoryByProductAndUser(@Param("productId") Long productId, @Param("userId") Long userId);

    /** Kiểm tra xem sản phẩm đã có auction đang chờ duyệt, SCHEDULED hoặc ACTIVE hay chưa. */
    @Query("""
            select count(a) from Auction a
            where a.product.productId = :productId
              and a.status in ('PENDING_REVIEW', 'SCHEDULED', 'ACTIVE')
            """)
    long countActiveOrScheduledByProductId(@Param("productId") Long productId);

    /** Kiểm tra xem sản phẩm đã có auction đang chờ duyệt, SCHEDULED hoặc ACTIVE hay chưa (loại trừ auctionId hiện tại khi update). */
    @Query("""
            select count(a) from Auction a
            where a.product.productId = :productId
              and a.auctionId <> :excludeAuctionId
              and a.status in ('PENDING_REVIEW', 'SCHEDULED', 'ACTIVE')
            """)
    long countActiveOrScheduledByProductIdExcluding(@Param("productId") Long productId,
                                                    @Param("excludeAuctionId") Long excludeAuctionId);

    interface StatusCountView {
        String getStatus();
        long getCount();
    }

    /** Đếm số lượng auction của seller gom nhóm theo trạng thái. */
    @Query("""
            select a.status as status, count(a) as count
            from Auction a
            where exists (select 1 from Inventory i where i.product = a.product and i.user.userId = :userId)
            group by a.status
            """)
    List<StatusCountView> countAuctionsByStatusForSeller(@Param("userId") Long userId);

    /** Số auction mới tạo trong tháng này của seller. */
    @Query("""
            select count(a)
            from Auction a
            where exists (select 1 from Inventory i where i.product = a.product and i.user.userId = :userId)
              and a.createdAt >= :startOfMonth
            """)
    long countNewThisMonthForSeller(@Param("userId") Long userId,
                                    @Param("startOfMonth") OffsetDateTime startOfMonth);

    /** Thời điểm mở phiên sớm nhất của các auction SCHEDULED của seller. */
    @Query("""
            select min(a.startTime)
            from Auction a
            where exists (select 1 from Inventory i where i.product = a.product and i.user.userId = :userId)
              and a.status = 'SCHEDULED'
              and a.startTime >= :now
            """)
    OffsetDateTime findNextOpenTimeForSeller(@Param("userId") Long userId,
                                            @Param("now") OffsetDateTime now);

    /** Giá bid cao nhất trong các phiên ACTIVE hiện tại của seller. */
    @Query("""
            select max(b.bidAmount)
            from Bid b
            join b.auction a
            where a.status = 'ACTIVE'
              and b.status = 'VALID'
              and exists (select 1 from Inventory i where i.product = a.product and i.user.userId = :userId)
            """)
    BigDecimal findHighestLiveBidForSeller(@Param("userId") Long userId);

    interface AuctionBidStatView {
        Long getAuctionId();
        long getBidCount();
        long getBidderCount();
        BigDecimal getHighestBid();
    }

    /** Thống kê bid (tổng số bid, số bidder duy nhất, giá bid cao nhất) cho tập các auction. */
    @Query("""
            select b.auction.auctionId as auctionId,
                   count(b.bidId) as bidCount,
                   count(distinct b.user.userId) as bidderCount,
                   max(b.bidAmount) as highestBid
            from Bid b
            where b.auction.auctionId in :auctionIds and b.status = 'VALID'
            group by b.auction.auctionId
            """)
    List<AuctionBidStatView> findBidStatsForAuctions(@Param("auctionIds") Collection<Long> auctionIds);

    interface AuctionDepositCountView {
        Long getAuctionId();
        long getDepositCount();
    }

    /** Số lượng cọc cho tập các auction. */
    @Query("""
            select d.auction.auctionId as auctionId, count(d.depositId) as depositCount
            from AuctionDeposit d
            where d.auction.auctionId in :auctionIds
            group by d.auction.auctionId
            """)
    List<AuctionDepositCountView> findDepositCountsForAuctions(@Param("auctionIds") Collection<Long> auctionIds);

    /** Lịch sử các bid hợp lệ của một auction (mới nhất trước). */
    @Query("""
            select b from Bid b
            join fetch b.user
            where b.auction.auctionId = :auctionId and b.status = 'VALID'
            order by b.bidId desc
            """)
    List<Bid> findValidBidsForAuction(@Param("auctionId") Long auctionId);

    // ----------------------------------------------------------------- Staff kiểm duyệt

    /**
     * Điều kiện lọc danh sách kiểm duyệt; mọi tham số đều có giá trị "không lọc" để tránh tham số null (Postgres không suy ra được kiểu):
     * - :pattern đã lower-case và escape bằng '!' (xem StaffAuctionService.likePattern); "%" = không lọc từ khoá.
     * - :exactId = 0L nghĩa là từ khoá không phải ID; :categoryId = -1L nghĩa là không lọc danh mục; :sellerPattern = '%' là không lọc seller.
     * - :useFrom / :useTo bật khoảng ngày gửi duyệt [:from, :toExclusive).
     * Seller = chủ kho có user id thấp nhất của sản phẩm (đúng người hiển thị ở danh sách); dùng exists nên không nhân dòng khi sản phẩm có nhiều chủ kho.
     */
    String REVIEW_FILTER = """
            where a.status = :status
              and (:pattern = '%' or (
                   (:exactId > 0L and a.auctionId = :exactId)
                   or lower(p.productName) like :pattern escape '!'
              ))
              and (:categoryId = -1L or c.categoryId = :categoryId)
              and (:sellerPattern = '%' or exists (
                   select 1 from Inventory i
                   where i.product = a.product
                     and lower(i.user.userName) like :sellerPattern escape '!'
                     and i.user.userId = (select min(i2.user.userId) from Inventory i2 where i2.product = a.product)))
              and (:useFrom = false or a.submittedAt >= :from)
              and (:useTo = false or a.submittedAt < :toExclusive)
            """;

    /** Danh sách phiên theo trạng thái kiểm duyệt cùng bộ lọc (kèm product + category). */
    @Query(value = "select a from Auction a join fetch a.product p join fetch p.category c " + REVIEW_FILTER,
            countQuery = "select count(a) from Auction a join a.product p join p.category c " + REVIEW_FILTER)
    Page<Auction> findForReview(@Param("status") String status,
                                @Param("pattern") String pattern,
                                @Param("exactId") long exactId,
                                @Param("categoryId") long categoryId,
                                @Param("sellerPattern") String sellerPattern,
                                @Param("useFrom") boolean useFrom,
                                @Param("from") OffsetDateTime from,
                                @Param("useTo") boolean useTo,
                                @Param("toExclusive") OffsetDateTime toExclusive,
                                Pageable pageable);

    long countByStatus(String status);

    /** Số phiên đã được duyệt từ :since (phiên đã duyệt có thể đã chuyển sang ACTIVE/ENDED). */
    @Query("select count(a) from Auction a where a.reviewedAt >= :since and a.status <> 'REJECTED'")
    long countApprovedSince(@Param("since") OffsetDateTime since);

    @Query("select count(a) from Auction a where a.reviewedAt >= :since and a.status = 'REJECTED'")
    long countRejectedSince(@Param("since") OffsetDateTime since);

    interface ProductSellerView {
        Long getProductId();
        String getSellerName();
    }

    /** Tên seller của từng sản phẩm (qua catalog.inventory), chủ kho có user id thấp nhất đứng trước. */
    @Query("select i.product.productId as productId, i.user.userName as sellerName from Inventory i where i.product.productId in :productIds order by i.user.userId")
    List<ProductSellerView> findSellerNames(@Param("productIds") Collection<Long> productIds);

    interface ProductSellerContactView {
        Long getSellerId();
        String getSellerName();
        String getSellerMail();
    }

    /** Liên hệ seller (chủ kho) của một sản phẩm, dùng để gửi thông báo duyệt phiên. */
    @Query("select i.user.userId as sellerId, i.user.userName as sellerName, i.user.userMail as sellerMail from Inventory i where i.product.productId = :productId order by i.user.userId")
    List<ProductSellerContactView> findSellerContacts(@Param("productId") Long productId);
}