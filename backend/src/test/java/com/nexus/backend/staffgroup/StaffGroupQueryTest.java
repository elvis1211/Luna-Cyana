package com.nexus.backend.staffgroup;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffgroup.dto.StaffListResponse;
import com.nexus.backend.staffgroup.dto.StaffSummaryResponse;
import com.nexus.backend.staffgroup.repository.StaffGroupMemberRepository;
import com.nexus.backend.staffgroup.service.StaffGroupService;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** Query native của nhóm Staff chạy trên PostgreSQL local (sau V23, V23_2); mỗi test rollback. */
@SpringBootTest
@Transactional
class StaffGroupQueryTest {

    @Autowired
    private StaffGroupService service;
    @Autowired
    private StaffGroupMemberRepository memberRepository;
    @Autowired
    private JdbcTemplate jdbc;

    private Long staffId;

    @BeforeEach
    void setUp() {
        staffId = jdbc.queryForObject("""
                insert into identity.users (user_name, password, user_mail, is_verified)
                values ('s01.query.staff', 'x', 's01.query.staff@nexus.local', true) returning user_id
                """, Long.class);
        jdbc.update("insert into identity.profile (user_id, full_name) values (?, 'Query Staff')", staffId);
        jdbc.update("""
                insert into identity.role_user (role_id, user_id)
                select role_id, ? from identity.role where role_name = 'STAFF'
                """, staffId);
        jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, 'REVIEW'), (?, 'SUPPORT')",
                staffId, staffId);
    }

    @Test
    @DisplayName("Danh sách Staff: lọc theo nhóm và từ khoá, trả nhóm và created_at")
    void listFiltersAndReturnsCreatedAt() {
        StaffListResponse review = service.list("REVIEW", "query staff", 1, 20);
        assertEquals(1, review.pagination().totalItems());
        StaffSummaryResponse row = review.data().get(0);
        assertEquals(PublicId.format(PublicId.USER, staffId), row.userId());
        assertEquals("Query Staff", row.fullName());
        assertEquals(List.of("REVIEW", "SUPPORT"), row.staffGroups());
        assertFalse(row.locked());
        assertNotNull(row.createdAt());

        assertEquals(0, service.list("FINANCE", "s01.query", 1, 20).pagination().totalItems());
    }

    @Test
    @DisplayName("Quyền nhóm của Staff: REVIEW + SUPPORT, phạm vi ASSIGNED")
    void groupPermissions() {
        List<Object[]> rows = memberRepository.findGroupPermissionScopesByUserId(staffId);
        List<String> codes = rows.stream().map(r -> (String) r[0]).toList();
        assertTrue(codes.contains("PRODUCT.APPROVE"));
        assertTrue(codes.contains("USER.VIEW"));
        assertFalse(codes.contains("AUCTION.APPROVE"));
        assertTrue(rows.stream().allMatch(r -> "ASSIGNED".equals(r[1])));
    }

    @Test
    @DisplayName("PUT groups: thay toàn bộ nhóm")
    void replaceGroups() {
        // S-02: actor_id của audit bắt buộc, nên cần một Admin thật (assigned_by cũng là FK tới users)
        Long adminId = jdbc.queryForObject("""
                insert into identity.users (user_name, password, user_mail, is_verified)
                values ('s01.query.admin', 'x', 's01.query.admin@nexus.local', true) returning user_id
                """, Long.class);
        service.setGroups(adminId, staffId, List.of("AUCTION"));
        assertEquals(List.of("AUCTION"), memberRepository.findGroupCodesByUserId(staffId));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from audit.audit_log
                where action = 'STAFF_GROUPS_CHANGED' and actor_id = ? and target_type = 'USER' and target_id = ?
                """, Integer.class, adminId, PublicId.format(PublicId.USER, staffId)));
    }
}
