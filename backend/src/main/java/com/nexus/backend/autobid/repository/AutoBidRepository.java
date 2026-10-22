package com.nexus.backend.autobid.repository;

import com.nexus.backend.autobid.entity.AutoBid;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.time.OffsetDateTime;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AutoBidRepository extends JpaRepository<AutoBid, Long> {

    Optional<AutoBid> findByUser_UserIdAndAuction_AuctionId(Long userId, Long auctionId);

    List<AutoBid> findByUser_UserIdAndAuction_AuctionIdIn(Long userId, Collection<Long> auctionIds);

    /** Các auto-bid ACTIVE của auction, trần cao nhất trước; bằng trần thì đăng ký sớm hơn đứng trước. */
    @Query("""
            select ab from AutoBid ab
              join fetch ab.user
            where ab.auction.auctionId = :auctionId and ab.status = 'ACTIVE'
            order by ab.maxBidAmount desc, ab.createdAt asc, ab.autoBidId asc
            """)
    List<AutoBid> findActiveByAuctionId(@Param("auctionId") Long auctionId);

    /** Khi auction kết thúc: mọi auto-bid còn hiệu lực (ACTIVE / LIMIT_EXCEEDED) chuyển sang ENDED. */
    @Modifying(flushAutomatically = true)
    @Query("""
            update AutoBid ab set ab.status = 'ENDED', ab.updatedAt = :now
            where ab.auction.auctionId = :auctionId and ab.status in ('ACTIVE', 'LIMIT_EXCEEDED')
            """)
    int endAllByAuctionId(@Param("auctionId") Long auctionId, @Param("now") OffsetDateTime now);
}
