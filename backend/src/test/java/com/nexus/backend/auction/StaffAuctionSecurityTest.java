package com.nexus.backend.auction;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.auction.controller.StaffAuctionController;
import com.nexus.backend.auction.service.StaffAuctionService;
import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.exception.ApiException;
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
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import com.nexus.backend.common.config.ProductImageResourceResolver;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** API kiểm duyệt qua filter chain thật và JWT thật: Staff/Admin vào được, Buyer/Seller 403. */
@WebMvcTest(controllers = StaffAuctionController.class)
@Import({SecurityConfig.class, JwtService.class, StaffAuctionSecurityTest.WebSecurity.class})
@MockitoBean(types = ProductImageResourceResolver.class)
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

    @Test
    @DisplayName("Danh sách chuyển nguyên các tham số lọc cho service; lỗi 400 trả {message}")
    void listForwardsFiltersAndReturnsBadRequestMessage() throws Exception {
        Cookie token = tokenOf("STAFF", REVIEW_PERMISSIONS);
        mockMvc.perform(get(BASE).cookie(token)
                        .param("status", "REJECTED").param("keyword", "rolex").param("categoryId", "CAT-002")
                        .param("seller", "an").param("submittedFrom", "2026-03-01").param("submittedTo", "2026-03-31")
                        .param("page", "2").param("size", "5"))
                .andExpect(status().isOk());
        verify(staffAuctionService).list("REJECTED", "rolex", "CAT-002", "an", "2026-03-01", "2026-03-31", 2, 5);

        when(staffAuctionService.list(any(), any(), any(), any(), eq("bad"), any(), anyInt(), anyInt()))
                .thenThrow(new ApiException(HttpStatus.BAD_REQUEST, "Invalid submittedFrom (expected yyyy-MM-dd)"));
        mockMvc.perform(get(BASE).cookie(token).param("submittedFrom", "bad"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Invalid submittedFrom (expected yyyy-MM-dd)"));
    }

    @Test
    void incrementSelectionRequiresAuctionApprovalPermission() throws Exception {
        String path = BASE + "/10/bid-increment";
        String body = "{\"bid_increment_percent\":10}";
        mockMvc.perform(post(path).cookie(tokenOf("STAFF", List.of("AUCTION.REVIEW")))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        mockMvc.perform(post(path).cookie(tokenOf("STAFF", List.of("AUCTION.APPROVE")))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
        verify(staffAuctionService).selectBidIncrement(1L, 10L, new java.math.BigDecimal("10"));
    }
}
