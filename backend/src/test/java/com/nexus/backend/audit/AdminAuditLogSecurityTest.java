package com.nexus.backend.audit;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.audit.controller.AdminAuditLogController;
import com.nexus.backend.audit.dto.AuditLogListResponse;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import com.nexus.backend.common.config.ProductImageResourceResolver;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** GET /api/v1/admin/audit-logs qua filter chain thật và JWT thật: chỉ ADMIN có AUDIT_LOG.VIEW (AC-02). */
@WebMvcTest(controllers = AdminAuditLogController.class)
@Import({SecurityConfig.class, JwtService.class, AdminAuditLogSecurityTest.WebSecurity.class})
@MockitoBean(types = ProductImageResourceResolver.class)
class AdminAuditLogSecurityTest {

    @EnableWebSecurity
    static class WebSecurity {
    }

    private static final String BASE = "/api/v1/admin/audit-logs";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @MockitoBean
    private AuditService auditService;

    private Cookie tokenOf(String role, List<String> permissions) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwtService.createAccessToken(1L, List.of(role), permissions));
    }

    @Test
    @DisplayName("ADMIN có AUDIT_LOG.VIEW: 200, truyền đúng filter xuống service")
    void adminWithPermissionIsAllowed() throws Exception {
        when(auditService.list(any(), any(), any(), any(), any()))
                .thenReturn(new AuditLogListResponse(List.of(), PaginationResponse.of(1, 20, 0)));
        mockMvc.perform(get(BASE).cookie(tokenOf("ADMIN", List.of("AUDIT_LOG.VIEW")))
                        .param("target_type", "PRODUCT").param("target_id", "PRD-120").param("actor_id", "USR-7")
                        .param("page", "2").param("size", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.page").value(1));
        verify(auditService).list("PRODUCT", "PRD-120", "USR-7", 2, 50);
    }

    @Test
    @DisplayName("ADMIN thiếu AUDIT_LOG.VIEW: 403")
    void adminWithoutPermissionIsForbidden() throws Exception {
        mockMvc.perform(get(BASE).cookie(tokenOf("ADMIN", List.of("STAFF_GROUP.MANAGE")))).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("STAFF, SELLER, BUYER: 403 kể cả khi token có AUDIT_LOG.VIEW")
    void nonAdminsAreForbidden() throws Exception {
        for (String role : List.of("STAFF", "SELLER", "BUYER")) {
            mockMvc.perform(get(BASE).cookie(tokenOf(role, List.of("AUDIT_LOG.VIEW")))).andExpect(status().isForbidden());
        }
    }

    @Test
    @DisplayName("Không token: 401")
    void anonymousIsUnauthorized() throws Exception {
        mockMvc.perform(get(BASE)).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Không có API sửa hay xoá audit log")
    void noWriteEndpoints() throws Exception {
        Cookie admin = tokenOf("ADMIN", List.of("AUDIT_LOG.VIEW"));
        mockMvc.perform(put(BASE + "/1").cookie(admin)).andExpect(status().is4xxClientError());
        mockMvc.perform(delete(BASE + "/1").cookie(admin)).andExpect(status().is4xxClientError());
    }
}
