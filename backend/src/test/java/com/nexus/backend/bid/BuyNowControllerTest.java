package com.nexus.backend.bid;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.bid.controller.BuyNowController;
import com.nexus.backend.bid.dto.response.BuyNowResponse;
import com.nexus.backend.bid.service.BidRateLimiter;
import com.nexus.backend.bid.service.BuyNowService;
import com.nexus.backend.common.config.ProductImageResourceResolver;
import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.exception.CodedApiException;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.common.security.StaffScope;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** POST /api/v1/auctions/{id}/buy-now qua filter chain và JWT thật: body thành công, body lỗi có mã, chặn Seller. */
@WebMvcTest(controllers = BuyNowController.class)
@Import({SecurityConfig.class, JwtService.class, StaffScope.class, BuyNowControllerTest.WebSecurity.class})
@MockitoBean(types = {ProductImageResourceResolver.class, BidRateLimiter.class})
class BuyNowControllerTest {

    @EnableWebSecurity
    static class WebSecurity {
    }

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @MockitoBean
    private BuyNowService buyNowService;

    private Cookie token(long userId, String role) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwtService.createAccessToken(userId, List.of(role), List.of()));
    }

    @Test
    @DisplayName("Buyer Mua ngay: 200 kèm giá, cọc cấn trừ, phần còn lại và hạn thanh toán; Idempotency-Key được chuyển xuống")
    void buyerBuysNow() throws Exception {
        when(buyNowService.buyNow(eq(9L), eq("AUC-5"), eq("k-1"))).thenReturn(new BuyNowResponse("Buy now successful",
                "AUC-005", new BigDecimal("5000.00"), new BigDecimal("500.00"), new BigDecimal("4500.00"),
                Instant.parse("2026-11-21T00:00:00Z")));
        mockMvc.perform(post("/api/v1/auctions/AUC-5/buy-now").cookie(token(9L, "BUYER")).header("Idempotency-Key", "k-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.price").value(5000.00))
                .andExpect(jsonPath("$.deposit_applied").value(500.00))
                .andExpect(jsonPath("$.remaining_amount").value(4500.00))
                .andExpect(jsonPath("$.payment_due_at").value("2026-11-21T00:00:00Z"));
    }

    @Test
    @DisplayName("Lỗi có mã trả {code, message, details} để FE đọc code")
    void codedErrorBody() throws Exception {
        when(buyNowService.buyNow(any(), any(), any())).thenThrow(new CodedApiException(HttpStatus.CONFLICT,
                BuyNowService.BUY_NOW_NOT_AVAILABLE, BuyNowService.MSG_NO_BUY_NOW, Map.of("buy_now_price", 1)));
        mockMvc.perform(post("/api/v1/auctions/AUC-5/buy-now").cookie(token(9L, "BUYER")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("BUY_NOW_NOT_AVAILABLE"))
                .andExpect(jsonPath("$.message").value(BuyNowService.MSG_NO_BUY_NOW))
                .andExpect(jsonPath("$.details.buy_now_price").value(1));
    }

    @Test
    @DisplayName("Seller 403, chưa đăng nhập 401, không gọi service")
    void sellerAndAnonymousRejected() throws Exception {
        mockMvc.perform(post("/api/v1/auctions/AUC-5/buy-now").cookie(token(3L, "SELLER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/auctions/AUC-5/buy-now")).andExpect(status().isUnauthorized());
        verify(buyNowService, never()).buyNow(any(), any(), any());
    }
}
