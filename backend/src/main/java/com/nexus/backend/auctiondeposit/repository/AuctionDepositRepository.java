package com.nexus.backend.auctiondeposit.repository;

import com.nexus.backend.entity.AuctionDeposit;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuctionDepositRepository extends JpaRepository<AuctionDeposit, Long> {

    Optional<AuctionDeposit> findByUser_UserIdAndAuction_AuctionId(Long userId, Long auctionId);

    List<AuctionDeposit> findByUser_UserIdAndAuction_AuctionIdIn(Long userId, Collection<Long> auctionIds);
}
