package com.nexus.backend.user.repository;

import com.nexus.backend.user.entity.UserAddress;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserAddressRepository extends JpaRepository<UserAddress, Long> {
    Optional<UserAddress> findFirstByUser_UserIdAndIsDefaultTrueAndStatusOrderByAddressIdDesc(Long userId, String status);
    Optional<UserAddress> findFirstByUser_UserIdAndStatusOrderByAddressIdDesc(Long userId, String status);
    List<UserAddress> findAllByUser_UserIdAndIsDefaultTrueAndStatus(Long userId, String status);
}
