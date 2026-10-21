package com.nexus.backend.auction.repository;

import com.nexus.backend.entity.Auction;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuctionRepository extends JpaRepository<Auction, Long> {

    /**
     * Khoá dòng auction (SELECT ... FOR UPDATE) để mọi thao tác đặt giá trên cùng một auction
     * được xử lý lần lượt — tránh 2 bid/auto-bid chạy đua làm sai giá hiện tại.
     * Chỉ gọi trong @Transactional.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Auction a where a.auctionId = :id")
    Optional<Auction> findByIdForUpdate(@Param("id") Long id);
}
