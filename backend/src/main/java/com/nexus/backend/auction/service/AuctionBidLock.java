package com.nexus.backend.auction.service;

import com.nexus.backend.auction.entity.Auction;
import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.common.exception.ApiException;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.util.Optional;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Khoá dòng auction cho thao tác đặt giá, chờ tối đa 2 giây rồi trả 409.
 * Nếu chờ vô thời hạn, request xếp hàng trên một phiên đông người sẽ giữ hết connection pool và làm nghẽn các phiên khác.
 * Dùng lock_timeout của PostgreSQL vì hint jakarta.persistence.lock.timeout chỉ hỗ trợ giá trị 0 trên PostgreSQL.
 */
@Component
public class AuctionBidLock {

    private final AuctionRepository auctionRepository;

    @PersistenceContext
    private EntityManager entityManager;

    public AuctionBidLock(AuctionRepository auctionRepository) {
        this.auctionRepository = auctionRepository;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Auction> acquire(Long auctionId) {
        entityManager.createNativeQuery("SET LOCAL lock_timeout = '2s'").executeUpdate();
        try {
            return auctionRepository.findByIdForUpdate(auctionId);
        } catch (PessimisticLockingFailureException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "This auction is busy. Please try again.");
        }
    }
}
