package com.nexus.backend.auth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.auth.dto.request.LoginRequest;
import com.nexus.backend.auth.dto.response.UserResponse;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.auth.service.LoginAttemptService;
import com.nexus.backend.auth.service.impl.AuthServiceImpl;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.staffgroup.repository.StaffGroupMemberRepository;
import com.nexus.backend.user.entity.User;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.crypto.password.PasswordEncoder;

/** AC-03: /auth/me và access token gộp quyền từ role + nhóm Staff, kèm staff_groups. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AuthServiceStaffGroupsTest {

    @Mock private UserRepository userRepository;
    @Mock private StaffGroupMemberRepository staffGroupMemberRepository;
    @Mock private JwtService jwtService;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private LoginAttemptService loginAttempts;
    @Mock private com.nexus.backend.auth.repository.RefreshTokenRepository refreshTokenRepository;

    @InjectMocks
    private AuthServiceImpl service;

    private final User user = new User();

    @BeforeEach
    void setUp() {
        user.setUserId(7L);
        user.setUserName("staff.review");
        user.setUserMail("staff.review@nexus.local");
        user.setPassword("hash");
        user.setVerified(true);
        when(userRepository.findById(7L)).thenReturn(Optional.of(user));
        when(userRepository.findByUserMailIgnoreCase(anyString())).thenReturn(Optional.of(user));
        when(userRepository.findRoleNamesByUserId(7L)).thenReturn(List.of("STAFF"));
        when(userRepository.findRolePermissionCodesByUserId(7L)).thenReturn(List.of("AUTH.LOGIN", "PROFILE.VIEW"));
        when(userRepository.findDirectPermissionCodesByUserId(7L)).thenReturn(List.of());
        when(staffGroupMemberRepository.findGroupCodesByUserId(7L)).thenReturn(List.of("REVIEW"));
        when(staffGroupMemberRepository.findGroupPermissionScopesByUserId(7L)).thenReturn(List.of(
                new Object[]{"TASK.VIEW", "ASSIGNED"},
                new Object[]{"TASK.CLAIM", "ASSIGNED"},
                new Object[]{"PRODUCT.REVIEW", "ALL"}));
        when(staffGroupMemberRepository.findScopedRolePermissionCodesByUserId(7L)).thenReturn(List.of());
        when(passwordEncoder.matches(anyString(), anyString())).thenReturn(true);
        when(jwtService.createAccessToken(any(), any(), any(), any())).thenReturn("access");
        when(jwtService.createRefreshToken(7L)).thenReturn(new JwtService.IssuedToken("refresh", Instant.now()));
    }

    @Test
    @DisplayName("/me: staff_groups và permissions = role + nhóm, không có dạng :ALL")
    void meMergesGroupPermissions() {
        UserResponse me = service.me(7L);
        assertEquals(List.of("REVIEW"), me.staffGroups());
        assertEquals(List.of("AUTH.LOGIN", "PRODUCT.REVIEW", "PROFILE.VIEW", "TASK.CLAIM", "TASK.VIEW"), me.permissions());
    }

    @Test
    @DisplayName("Token: claim staff_groups, quyền phạm vi ALL thêm authority <CODE>:ALL")
    @SuppressWarnings("unchecked")
    void tokenCarriesGroupsAndAllScope() {
        service.login(new LoginRequest("staff.review@nexus.local", "Abc@1234"), "127.0.0.1");

        ArgumentCaptor<Collection<String>> groups = ArgumentCaptor.forClass(Collection.class);
        ArgumentCaptor<Collection<String>> permissions = ArgumentCaptor.forClass(Collection.class);
        verify(jwtService).createAccessToken(eq(7L), eq(List.of("STAFF")), groups.capture(), permissions.capture());
        assertEquals(List.of("REVIEW"), List.copyOf(groups.getValue()));
        assertTrue(permissions.getValue().contains("TASK.VIEW"));
        assertTrue(permissions.getValue().contains("PRODUCT.REVIEW:ALL"));
        assertFalse(permissions.getValue().contains("TASK.VIEW:ALL"));
    }

    @Test
    @DisplayName("Quyền theo phạm vi cấp qua role (ADMIN) mang phạm vi ALL")
    @SuppressWarnings("unchecked")
    void rolePermissionsAreAllScope() {
        when(staffGroupMemberRepository.findGroupCodesByUserId(7L)).thenReturn(List.of());
        when(staffGroupMemberRepository.findGroupPermissionScopesByUserId(7L)).thenReturn(List.of());
        when(userRepository.findRolePermissionCodesByUserId(7L)).thenReturn(List.of("TASK.VIEW", "TASK.REASSIGN"));
        when(staffGroupMemberRepository.findScopedRolePermissionCodesByUserId(7L)).thenReturn(List.of("TASK.VIEW"));

        service.login(new LoginRequest("staff.review@nexus.local", "Abc@1234"), "127.0.0.1");

        ArgumentCaptor<Collection<String>> permissions = ArgumentCaptor.forClass(Collection.class);
        verify(jwtService).createAccessToken(eq(7L), any(), any(), permissions.capture());
        assertTrue(permissions.getValue().contains("TASK.VIEW:ALL"));
        assertEquals(List.of(), service.me(7L).staffGroups());
    }
}
