package com.nexus.backend.auction;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.auction.controller.StaffAuctionController;
import com.nexus.backend.auction.service.StaffAuctionService;
import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** API kiểm duyệt qua filter chain thật và JWT thật: Staff/Admin vào được, Buyer/Seller 403. */
@WebMvcTest(controllers = StaffAuctionController.class)
@Import({SecurityConfig.class, JwtService.class, StaffAuctionSecurityTest.WebSecurity.class})
class StaffAuctionSecurityTest {

    @EnableWebSecurity
    static class WebSecurity {
    }

    private static final String BASE = "/api/v1/staff/auctions";
    private static final String REJECT_BODY = "{\"reason\":\"Ảnh không rõ\"}";
    private static final List<String> REVIEW_PERMISSIONS = List.of("AUCTION.REVIEW", "AUCTION.APPROVE", "AUCTION.REJECT");

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @MockitoBean
    private StaffAuctionService staffAuctionService;

    private Cookie tokenOf(String role, List<String> permissions) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwtService.createAccessToken(1L, List.of(role), permissions));
    }

    @ParameterizedTest
    @ValueSource(strings = {"STAFF", "ADMIN"})
    @DisplayName("Staff/Admin có quyền: gọi được toàn bộ API kiểm duyệt")
    void reviewersAreAllowed(String role) throws Exception {
        Cookie token = tokenOf(role, REVIEW_PERMISSIONS);
        mockMvc.perform(get(BASE).cookie(token)).andExpect(status().isOk());
        mockMvc.perform(get(BASE + "/summary").cookie(token)).andExpect(status().isOk());
        mockMvc.perform(get(BASE + "/10").cookie(token)).andExpect(status().isOk());
        mockMvc.perform(post(BASE + "/10/approve").cookie(token)).andExpect(status().isOk());
        mockMvc.perform(post(BASE + "/10/reject").cookie(token)
                .contentType(MediaType.APPLICATION_JSON).content(REJECT_BODY)).andExpect(status().isOk());
    }

    @ParameterizedTest
    @ValueSource(strings = {"BUYER", "SELLER"})
    @DisplayName("Buyer/Seller: 403")
    void othersAreForbidden(String role) throws Exception {
        Cookie token = tokenOf(role, List.of("PROFILE_READ"));
        mockMvc.perform(get(BASE).cookie(token)).andExpect(status().isForbidden());
        mockMvc.perform(get(BASE + "/10").cookie(token)).andExpect(status().isForbidden());
        mockMvc.perform(post(BASE + "/10/approve").cookie(token)).andExpect(status().isForbidden());
        mockMvc.perform(post(BASE + "/10/reject").cookie(token)
                .contentType(MediaType.APPLICATION_JSON).content(REJECT_BODY)).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Chi tiết cần AUCTION.REVIEW; id sai định dạng: 400")
    void detailNeedsReviewPermissionAndValidId() throws Exception {
        mockMvc.perform(get(BASE + "/10").cookie(tokenOf("STAFF", List.of("AUCTION.APPROVE")))).andExpect(status().isForbidden());
        mockMvc.perform(get(BASE + "/abc").cookie(tokenOf("STAFF", REVIEW_PERMISSIONS))).andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Staff thiếu quyền AUCTION.APPROVE: không duyệt được")
    void approveNeedsPermission() throws Exception {
        Cookie token = tokenOf("STAFF", List.of("AUCTION.REVIEW"));
        mockMvc.perform(get(BASE).cookie(token)).andExpect(status().isOk());
        mockMvc.perform(post(BASE + "/10/approve").cookie(token)).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Chưa đăng nhập: 401")
    void anonymousIsUnauthorized() throws Exception {
        mockMvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(BASE + "/10")).andExpect(status().isUnauthorized());
        mockMvc.perform(post(BASE + "/10/approve")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Từ chối không có lý do: 400")
    void rejectNeedsReason() throws Exception {
        mockMvc.perform(post(BASE + "/10/reject").cookie(tokenOf("STAFF", REVIEW_PERMISSIONS))
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\" \"}")).andExpect(status().isBadRequest());
    }
}
