package com.nexus.backend.auth.repository;

import com.nexus.backend.user.entity.User;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUserMailIgnoreCase(String userMail);

    boolean existsByUserMailIgnoreCase(String userMail);

    boolean existsByUserNameIgnoreCase(String userName);

    boolean existsByPhoneNumberIn(Collection<String> phoneNumbers);

    /** Tên các role của user (vd: BUYER, SELLER). */
    @Query("""
            select r.roleName
            from RoleUser ru join ru.role r
            where ru.user.userId = :userId
            order by r.roleName
            """)
    List<String> findRoleNamesByUserId(@Param("userId") Long userId);

    /** Mã permission user có được thông qua các role của mình. */
    @Query("""
            select p.code
            from RolePermission rp join rp.permission p
            where rp.role.roleId in (select ru.role.roleId from RoleUser ru where ru.user.userId = :userId)
            """)
    List<String> findRolePermissionCodesByUserId(@Param("userId") Long userId);

    /** Mã permission được gán thẳng cho user (bảng permission_user). */
    @Query("""
            select p.code
            from PermissionUser pu join pu.permission p
            where pu.user.userId = :userId
            """)
    List<String> findDirectPermissionCodesByUserId(@Param("userId") Long userId);
}
