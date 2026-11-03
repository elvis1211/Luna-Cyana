package com.nexus.backend.user.repository;

import com.nexus.backend.user.entity.UserAddress;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserAddressRepository extends JpaRepository<UserAddress, Long> {
    Optional<UserAddress> findFirstByUser_UserIdAndIsDefaultTrueAndStatusOrderByAddressIdDesc(Long userId, String status);
    Optional<UserAddress> findFirstByUser_UserIdAndStatusOrderByAddressIdDesc(Long userId, String status);
    List<UserAddress> findAllByUser_UserIdAndIsDefaultTrueAndStatus(Long userId, String status);
    List<UserAddress> findAllByUser_UserIdAndStatusOrderByIsDefaultDescAddressIdAsc(Long userId, String status);
    long countByUser_UserIdAndStatus(Long userId, String status);

    /** Bỏ mặc định của mọi địa chỉ ACTIVE của user (trừ keepId) ngay lập tức, để unique index "1 mặc định" không bị vi phạm khi flush. */
    @Modifying(flushAutomatically = true)
    @Query("update UserAddress a set a.isDefault = false where a.user.userId = :userId and a.isDefault = true and a.status = 'ACTIVE' and a.addressId <> :keepId")
    int clearDefaults(@Param("userId") Long userId, @Param("keepId") Long keepId);
}
