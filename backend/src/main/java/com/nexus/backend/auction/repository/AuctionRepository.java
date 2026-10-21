package com.nexus.backend.auction.repository;

import com.nexus.backend.entity.Auction;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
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

    /** Nạp nhiều auction kèm product + category trong 1 query (tránh N+1 khi dựng danh sách). */
    @Query("select a from Auction a join fetch a.product p join fetch p.category where a.auctionId in :ids")
    List<Auction> findAllWithProductByIdIn(@Param("ids") Collection<Long> ids);
}
