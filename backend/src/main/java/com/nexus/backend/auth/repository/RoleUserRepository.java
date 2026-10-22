package com.nexus.backend.auth.repository;

import com.nexus.backend.role.entity.RoleUser;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoleUserRepository extends JpaRepository<RoleUser, RoleUser.RoleUserId> {
}
