package com.nexus.backend.bid.repository;

import com.nexus.backend.bid.entity.Bid;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BidRepository extends JpaRepository<Bid, Long> {

    /** Giá cao nhất hiện tại của một auction. */
    interface AuctionTopAmount {
        Long getAuctionId();

        BigDecimal getTopAmount();
    }

    /**
     * Bid hợp lệ MỚI NHẤT của user trên từng auction (kèm auction + product), bid mới nhất đứng đầu.
     * Mỗi auction đúng 1 dòng — đây là danh sách của trang Bid History.
     */
    @Query("""
            select b from Bid b
              join fetch b.auction a
              join fetch a.product
            where b.user.userId = :userId
              and b.status = 'VALID'
              and b.bidId = (select max(b2.bidId) from Bid b2
                             where b2.user.userId = :userId
                               and b2.status = 'VALID'
                               and b2.auction.auctionId = b.auction.auctionId)
            order by b.bidId desc
            """)
    List<Bid> findLatestValidBidPerAuction(@Param("userId") Long userId);

    /** Giá cao nhất (bid VALID) của mỗi auction trong danh sách. Auction chưa có bid thì không có dòng. */
    @Query("""
            select b.auction.auctionId as auctionId, max(b.bidAmount) as topAmount
            from Bid b
            where b.auction.auctionId in :auctionIds and b.status = 'VALID'
            group by b.auction.auctionId
            """)
    List<AuctionTopAmount> findTopAmounts(@Param("auctionIds") Collection<Long> auctionIds);

    /** Bid log của một auction, mới nhất trước. */
    Page<Bid> findByAuction_AuctionIdAndStatusOrderByBidIdDesc(Long auctionId, String status, Pageable pageable);

    /** Bid cao nhất của một user trên auction. */
    Optional<Bid> findFirstByAuction_AuctionIdAndUser_UserIdAndStatusOrderByBidAmountDesc(Long auctionId, Long userId, String status);

    /** Bid đã đặt trước đó với cùng Idempotency-Key. */
    Optional<Bid> findByUser_UserIdAndAuction_AuctionIdAndIdempotencyKey(Long userId, Long auctionId, String idempotencyKey);

    /** Bid dẫn đầu của auction: giá cao nhất, bằng giá thì ai đặt trước thắng. */
    Optional<Bid> findFirstByAuction_AuctionIdAndStatusOrderByBidAmountDescBidIdAsc(Long auctionId, String status);
}
