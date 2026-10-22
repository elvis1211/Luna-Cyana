package com.nexus.backend.auctiondeposit.repository;

import com.nexus.backend.auctiondeposit.entity.AuctionDeposit;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuctionDepositRepository extends JpaRepository<AuctionDeposit, Long> {

    Optional<AuctionDeposit> findByUser_UserIdAndAuction_AuctionId(Long userId, Long auctionId);

    List<AuctionDeposit> findByUser_UserIdAndAuction_AuctionIdIn(Long userId, Collection<Long> auctionIds);

    /** Toàn bộ cọc của một auction (kèm user) — dùng khi chốt phiên. */
    @Query("select d from AuctionDeposit d join fetch d.user where d.auction.auctionId = :auctionId")
    List<AuctionDeposit> findAllByAuctionId(@Param("auctionId") Long auctionId);

    /** Số người đã đăng ký (khoá cọc) của từng auction. */
    interface AuctionRegistrationCount {
        Long getAuctionId();

        long getRegistrations();
    }

    /** Đếm số lượt đăng ký của nhiều auction trong 1 query; auction chưa có ai đăng ký thì không có dòng. */
    @Query("""
            select d.auction.auctionId as auctionId, count(d) as registrations
            from AuctionDeposit d
            where d.auction.auctionId in :auctionIds
            group by d.auction.auctionId
            """)
    List<AuctionRegistrationCount> countRegistrations(@Param("auctionIds") Collection<Long> auctionIds);
}
