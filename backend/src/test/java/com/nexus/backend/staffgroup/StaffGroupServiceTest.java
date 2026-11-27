package com.nexus.backend.staffgroup;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.staffgroup.dto.StaffGroupsResponse;
import com.nexus.backend.staffgroup.entity.StaffGroup;
import com.nexus.backend.staffgroup.entity.StaffGroupMember;
import com.nexus.backend.staffgroup.repository.StaffGroupMemberRepository;
import com.nexus.backend.staffgroup.repository.StaffGroupRepository;
import com.nexus.backend.staffgroup.service.StaffGroupService;
import com.nexus.backend.task.service.StaffTaskService;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class StaffGroupServiceTest {

    private static final Set<String> CODES = Set.of("SUPPORT", "REVIEW", "AUCTION", "OPERATIONS", "FINANCE");

    @Mock private StaffGroupRepository staffGroupRepository;
    @Mock private StaffGroupMemberRepository memberRepository;
    @Mock private UserRepository userRepository;
    @Mock private AuditService auditService;
    @Mock private StaffTaskService staffTaskService;
    @Mock private com.nexus.backend.staffgroup.repository.StaffAdminRepository staffAdminRepository;

    @InjectMocks
    private StaffGroupService service;

    /** Giả lập identity.staff_group: chỉ trả các mã có trong 5 nhóm. */
    private void stubGroups() {
        when(staffGroupRepository.findAllById(org.mockito.ArgumentMatchers.<Iterable<String>>any())).thenAnswer(inv -> {
            Iterable<String> ids = inv.getArgument(0);
            List<StaffGroup> found = new java.util.ArrayList<>();
            for (String id : ids) {
                if (CODES.contains(id)) {
                    StaffGroup g = new StaffGroup();
                    g.setGroupCode(id);
                    found.add(g);
                }
            }
            return found;
        });
    }

    @Test
    @DisplayName("Mã hợp lệ: loại trùng, bỏ khoảng trắng, sắp xếp")
    void validCodes() {
        stubGroups();
        assertEquals(List.of("AUCTION", "REVIEW"), service.validateGroupCodes(List.of("REVIEW", " AUCTION", "REVIEW")));
    }

    @Test
    @DisplayName("AC-05: không chọn nhóm, null, rỗng hoặc sai mã => 400 Invalid staff group")
    void invalidCodes() {
        for (List<String> codes : Arrays.asList(null, List.<String>of(), List.of(" "))) {
            ApiException ex = assertThrows(ApiException.class, () -> service.validateGroupCodes(codes));
            assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
            assertEquals("Invalid staff group", ex.getMessage());
        }
        stubGroups();
        ApiException ex = assertThrows(ApiException.class, () -> service.validateGroupCodes(List.of("REVIEW", "HR")));
        assertEquals("Invalid staff group", ex.getMessage());
        // phân biệt hoa thường: mã phải đúng như trong identity.staff_group
        assertThrows(ApiException.class, () -> service.validateGroupCodes(List.of("review")));
    }

    @Test
    @DisplayName("PUT groups: user không phải STAFF => 404, không ghi gì")
    void setGroupsNotStaff() {
        stubGroups();
        when(userRepository.existsById(9L)).thenReturn(true);
        when(userRepository.findRoleNamesByUserId(9L)).thenReturn(List.of("BUYER"));
        ApiException ex = assertThrows(ApiException.class, () -> service.setGroups(1L, 9L, List.of("REVIEW")));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
        verify(memberRepository, never()).deleteByUserId(9L);
        verify(auditService, never()).log(any(), anyString(), anyString(), anyString(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("PUT groups: xoá nhóm cũ, ghi nhóm mới kèm assigned_by, ghi audit, thu hồi task của nhóm bị gỡ")
    void setGroupsReplacesAll() {
        stubGroups();
        when(userRepository.existsById(7L)).thenReturn(true);
        when(userRepository.findRoleNamesByUserId(7L)).thenReturn(List.of("STAFF"));
        when(memberRepository.findGroupCodesByUserId(7L)).thenReturn(List.of("AUCTION", "REVIEW"));
        when(staffTaskService.releaseByAssignee(7L, List.of("REVIEW", "SUPPORT"))).thenReturn(1);

        StaffGroupsResponse response = service.setGroups(1L, 7L, List.of("SUPPORT", "REVIEW"));

        assertEquals("USR-007", response.userId());
        assertEquals(List.of("REVIEW", "SUPPORT"), response.staffGroups());
        assertEquals(1, response.releasedTasks());
        verify(auditService).log(eq(1L), eq("STAFF_GROUPS_CHANGED"), eq("USER"), eq("USR-007"), isNull(), isNull(),
                eq(Map.of("staff_groups", List.of("AUCTION", "REVIEW"))),
                eq(Map.of("staff_groups", List.of("REVIEW", "SUPPORT"))));
        verify(memberRepository).deleteByUserId(7L);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<StaffGroupMember>> saved = ArgumentCaptor.forClass(List.class);
        verify(memberRepository).saveAll(saved.capture());
        assertEquals(2, saved.getValue().size());
        assertEquals(1L, saved.getValue().get(0).getAssignedBy());
        assertEquals(7L, saved.getValue().get(0).getId().getUserId());
    }

    @Test
    @DisplayName("Danh sách: group sai mã 400, size > 100 400")
    void listValidation() {
        when(staffGroupRepository.existsById("HR")).thenReturn(false);
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> service.list("HR", null, 1, 20)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> service.list(null, null, 1, 101)).getStatus());
        verify(memberRepository, never()).findGroupCodesByUserIds(anyList());
    }
}
