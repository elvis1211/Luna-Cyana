package com.nexus.backend.autobid.repository;

import com.nexus.backend.entity.AutoBid;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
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
}
