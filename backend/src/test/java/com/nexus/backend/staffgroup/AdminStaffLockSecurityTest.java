package com.nexus.backend.staffgroup;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.common.config.ProductImageResourceResolver;
import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.common.security.StaffScope;
import com.nexus.backend.staffgroup.controller.AdminStaffController;
import com.nexus.backend.staffgroup.controller.AdminStaffGroupController;
import com.nexus.backend.staffgroup.dto.StaffCountSummaryResponse;
import com.nexus.backend.staffgroup.dto.StaffGroupPolicyListResponse;
import com.nexus.backend.staffgroup.dto.StaffLockResponse;
import com.nexus.backend.staffgroup.service.StaffGroupService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** AC-03/AC-04: chỉ Admin có STAFF_GROUP.MANAGE gọi được lock, summary, staff-groups (filter chain + JWT thật). */
@WebMvcTest(controllers = {AdminStaffController.class, AdminStaffGroupController.class})
@Import({SecurityConfig.class, JwtService.class, StaffScope.class, AdminStaffLockSecurityTest.WebSecurity.class})
@MockitoBean(types = ProductImageResourceResolver.class)
class AdminStaffLockSecurityTest {

    @EnableWebSecurity
    static class WebSecurity {
    }

    private static final String LOCK_BODY = "{\"locked\":true,\"reason\":\"Nghỉ việc\"}";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @MockitoBean
    private StaffGroupService staffGroupService;

    private Cookie staffToken() {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwtService.createAccessToken(7L, List.of("STAFF"),
                List.of("REVIEW"), List.of("TASK.VIEW", "TASK.CLAIM", "PRODUCT.APPROVE")));
    }

    private Cookie adminToken(List<String> permissions) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwtService.createAccessToken(1L, List.of("ADMIN"), permissions));
    }

    @Test
    @DisplayName("Chưa đăng nhập 401; Staff 403; Admin thiếu STAFF_GROUP.MANAGE 403")
    void onlyAdminWithManage() throws Exception {
        for (Cookie denied : List.of(staffToken(), adminToken(List.of("USER.CREATE")))) {
            mockMvc.perform(put("/api/v1/admin/staff/USR-7/lock").cookie(denied)
                    .contentType(MediaType.APPLICATION_JSON).content(LOCK_BODY)).andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/admin/staff/summary").cookie(denied)).andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/admin/staff-groups").cookie(denied)).andExpect(status().isForbidden());
        }
        mockMvc.perform(put("/api/v1/admin/staff/USR-7/lock")
                .contentType(MediaType.APPLICATION_JSON).content(LOCK_BODY)).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/staff/summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/staff-groups")).andExpect(status().isUnauthorized());
        verify(staffGroupService, never()).setLocked(anyLong(), anyLong(), any(), any());
    }

    @Test
    @DisplayName("Admin khoá Staff: nhận USR-7, trả is_locked và released_tasks")
    void adminLocks() throws Exception {
        when(staffGroupService.setLocked(eq(1L), eq(7L), eq(true), eq("Nghỉ việc")))
                .thenReturn(new StaffLockResponse("USR-007", true, 2));
        mockMvc.perform(put("/api/v1/admin/staff/USR-7/lock").cookie(adminToken(List.of("STAFF_GROUP.MANAGE")))
                        .contentType(MediaType.APPLICATION_JSON).content(LOCK_BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user_id").value("USR-007"))
                .andExpect(jsonPath("$.is_locked").value(true))
                .andExpect(jsonPath("$.released_tasks").value(2));
        mockMvc.perform(put("/api/v1/admin/staff/abc/lock").cookie(adminToken(List.of("STAFF_GROUP.MANAGE")))
                        .contentType(MediaType.APPLICATION_JSON).content(LOCK_BODY))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Admin xem summary và staff-groups")
    void adminReads() throws Exception {
        when(staffGroupService.summary()).thenReturn(new StaffCountSummaryResponse(3, 2, 1,
                List.of(new StaffCountSummaryResponse.GroupCount("REVIEW", "Review", 2, 1, 1))));
        when(staffGroupService.groupPolicies()).thenReturn(new StaffGroupPolicyListResponse(List.of(
                new StaffGroupPolicyListResponse.Group("REVIEW", "Review", null, 2, 1, "ASSIGNED",
                        List.of("TASK.CLAIM"), List.of(new StaffGroupPolicyListResponse.PermissionScope(
                        "TASK.CLAIM", "Claim staff task", "ASSIGNED")), null))));
        Cookie admin = adminToken(List.of("STAFF_GROUP.MANAGE"));
        mockMvc.perform(get("/api/v1/admin/staff/summary").cookie(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.locked").value(1))
                .andExpect(jsonPath("$.groups[0].group_code").value("REVIEW"));
        mockMvc.perform(get("/api/v1/admin/staff-groups").cookie(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups[0].permissions[0]").value("TASK.CLAIM"))
                .andExpect(jsonPath("$.groups[0].permission_scopes[0].scope").value("ASSIGNED"));
    }
}
