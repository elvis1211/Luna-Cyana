package com.nexus.backend.wallet.repository;

import com.nexus.backend.wallet.entity.Wallet;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WalletRepository extends JpaRepository<Wallet, Long> {

    /** Đọc ví của user (không khoá) — chỉ để hiển thị số dư. */
    Optional<Wallet> findByUser_UserId(Long userId);

    /** Khoá ví của user (SELECT ... FOR UPDATE) trước khi cộng/trừ số dư. Chỉ gọi trong @Transactional. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from Wallet w where w.user.userId = :userId")
    Optional<Wallet> findByUserIdForUpdate(@Param("userId") Long userId);
}
