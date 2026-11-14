package com.nexus.backend.dashboard;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.dashboard.controller.AdminDashboardController;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse;
import com.nexus.backend.dashboard.service.AdminDashboardService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import com.nexus.backend.common.config.ProductImageResourceResolver;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** Số liệu tài chính chỉ dành cho Admin: Staff cũng bị 403. */
@WebMvcTest(controllers = AdminDashboardController.class)
@Import({SecurityConfig.class, JwtService.class, AdminDashboardSecurityTest.WebSecurity.class})
@MockitoBean(types = ProductImageResourceResolver.class)
class AdminDashboardSecurityTest {

    @EnableWebSecurity
    static class WebSecurity {
    }

    private static final String URL = "/api/v1/admin/dashboard";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @MockitoBean
    private AdminDashboardService service;

    private Cookie tokenOf(String role) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwtService.createAccessToken(1L, List.of(role), List.of()));
    }

    @Test
    @DisplayName("Admin: 200, mặc định kỳ 30D")
    void adminIsAllowed() throws Exception {
        mockMvc.perform(get(URL).cookie(tokenOf("ADMIN"))).andExpect(status().isOk());
        verify(service).get("30D");
    }

    @Test
    @DisplayName("JSON giữ khoá snake_case và vẫn trả khoá có giá trị null, vì giao diện phân biệt null với số")
    void untrackedFieldsAreSerializedAsNull() throws Exception {
        when(service.get("7D")).thenReturn(new AdminDashboardResponse("7D", "previous 7 days", List.of(),
                null, null, null, null, List.of(), null, null, Map.of(), List.of(), null,
                new AdminDashboardResponse.Auctions(0, 0, null, null, null),
                new AdminDashboardResponse.Users(0, 0, 0, 0)));
        mockMvc.perform(get(URL).param("period", "7D").cookie(tokenOf("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("\"comparison_label\":\"previous 7 days\"")))
                .andExpect(content().string(containsString("\"escrow\":null")))
                .andExpect(content().string(containsString("\"cash_flow\":null")))
                .andExpect(content().string(containsString("\"carriers\":null")))
                .andExpect(content().string(containsString("\"sell_through_rate\":null")));
    }

    @ParameterizedTest
    @ValueSource(strings = {"STAFF", "SELLER", "BUYER"})
    @DisplayName("Không phải Admin: 403")
    void othersAreForbidden(String role) throws Exception {
        mockMvc.perform(get(URL).cookie(tokenOf(role))).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Chưa đăng nhập: 401")
    void anonymousIsUnauthorized() throws Exception {
        mockMvc.perform(get(URL)).andExpect(status().isUnauthorized());
    }
}
