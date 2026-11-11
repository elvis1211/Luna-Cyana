package com.nexus.backend.staffgroup.repository;

import com.nexus.backend.staffgroup.entity.StaffGroupMember;
import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StaffGroupMemberRepository extends JpaRepository<StaffGroupMember, StaffGroupMember.StaffGroupMemberId> {

    /** Mã nhóm của user, sắp xếp ổn định. */
    @Query("""
            select m.id.groupCode
            from StaffGroupMember m
            where m.id.userId = :userId
            order by m.id.groupCode
            """)
    List<String> findGroupCodesByUserId(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from StaffGroupMember m where m.id.userId = :userId")
    int deleteByUserId(@Param("userId") Long userId);

    /** Một dòng: [0] mã nhóm, [1] user_id — dùng để gom nhóm cho nhiều user trong một trang danh sách. */
    @Query("""
            select m.id.groupCode, m.id.userId
            from StaffGroupMember m
            where m.id.userId in :userIds
            order by m.id.groupCode
            """)
    List<Object[]> findGroupCodesByUserIds(@Param("userIds") List<Long> userIds);

    /** Một dòng: [0] mã quyền, [1] scope (ASSIGNED/ALL) — quyền user có được qua các nhóm của mình. */
    @Query(value = """
            select p.code, gp.scope
            from identity.staff_group_member m
            join identity.group_permission gp on gp.group_code = m.group_code
            join identity.permission p on p.permission_id = gp.permission_id
            where m.user_id = :userId
            """, nativeQuery = true)
    List<Object[]> findGroupPermissionScopesByUserId(@Param("userId") Long userId);

    /**
     * Mã quyền user có qua role mà cũng là quyền theo phạm vi (có trong group_permission).
     * Quyền cấp qua role không bị giới hạn theo nhóm nên mang phạm vi ALL (vd: ADMIN thấy toàn hệ thống).
     */
    @Query(value = """
            select distinct p.code
            from identity.role_user ru
            join identity.role_permission rp on rp.role_id = ru.role_id
            join identity.permission p on p.permission_id = rp.permission_id
            where ru.user_id = :userId
              and exists (select 1 from identity.group_permission gp where gp.permission_id = p.permission_id)
            """, nativeQuery = true)
    List<String> findScopedRolePermissionCodesByUserId(@Param("userId") Long userId);

    /** Một dòng của danh sách Staff (projection của searchStaff). */
    interface StaffRow {
        Long getUserId();
        String getUserName();
        String getUserMail();
        String getFullName();
        Boolean getLocked();
        Instant getCreatedAt();
    }

    /** Tài khoản có role STAFF, lọc theo nhóm (null = mọi nhóm) và từ khoá trên tên đăng nhập, email, họ tên. */
    @Query(value = """
            select u.user_id as "userId", u.user_name as "userName", u.user_mail as "userMail",
                   pf.full_name as "fullName", u.is_locked as "locked",
                   u.created_at as "createdAt"
            from identity.users u
            join identity.role_user ru on ru.user_id = u.user_id
            join identity.role r on r.role_id = ru.role_id and r.role_name = 'STAFF'
            left join identity.profile pf on pf.user_id = u.user_id
            where (cast(:group as varchar) is null or exists (
                      select 1 from identity.staff_group_member m
                      where m.user_id = u.user_id and m.group_code = cast(:group as varchar)))
              and (cast(:keyword as varchar) is null
                   or u.user_name ilike '%' || cast(:keyword as varchar) || '%'
                   or u.user_mail ilike '%' || cast(:keyword as varchar) || '%'
                   or pf.full_name ilike '%' || cast(:keyword as varchar) || '%')
            order by u.user_id
            """,
            countQuery = """
            select count(*)
            from identity.users u
            join identity.role_user ru on ru.user_id = u.user_id
            join identity.role r on r.role_id = ru.role_id and r.role_name = 'STAFF'
            left join identity.profile pf on pf.user_id = u.user_id
            where (cast(:group as varchar) is null or exists (
                      select 1 from identity.staff_group_member m
                      where m.user_id = u.user_id and m.group_code = cast(:group as varchar)))
              and (cast(:keyword as varchar) is null
                   or u.user_name ilike '%' || cast(:keyword as varchar) || '%'
                   or u.user_mail ilike '%' || cast(:keyword as varchar) || '%'
                   or pf.full_name ilike '%' || cast(:keyword as varchar) || '%')
            """,
            nativeQuery = true)
    Page<StaffRow> searchStaff(@Param("group") String group, @Param("keyword") String keyword, Pageable pageable);
}
