package com.nexus.backend.user;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.bid.controller.BidController;
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.bid.service.BidRateLimiter;
import com.nexus.backend.bid.service.BidService;
import com.nexus.backend.common.config.ProductImageResourceResolver;
import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Rule STAFF_BLOCKED_ENDPOINTS trong SecurityConfig qua filter chain thật và JWT thật trong cookie.
 * Chỉ nạp BidController (để thử đặt giá thật); đường dẫn khác không có controller trong test này,
 * nên "qua được security" nghĩa là status khác 401/403.
 */
@WebMvcTest(controllers = BidController.class)
@Import({SecurityConfig.class, JwtService.class, StaffBuyerEndpointSecurityTest.WebSecurity.class})
class StaffBuyerEndpointSecurityTest {

    /** Test slice không nạp auto-config của Spring Security nên phải bật HttpSecurity ở đây. */
    @EnableWebSecurity
    static class WebSecurity {
    }

    private static final String BID_BODY = "{\"auction_id\":\"AUC-001\",\"bid_amount\":1000000}";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private BidService bidService;

    @MockitoBean
    private BidPlacementService bidPlacementService;

    /** BidController cần bean này; mock (check() không làm gì) để test chỉ đo phân quyền, không dính giới hạn 5 bid/10s. */
    @MockitoBean
    private BidRateLimiter bidRateLimiter;

    /** WebConfig cần bean này (kiểm tra quyền xem ảnh /images/**); web slice không tự nạp nên mock. */
    @MockitoBean
    private ProductImageResourceResolver productImageResourceResolver;

    private Cookie tokenOf(String... roles) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE,
                jwtService.createAccessToken(1L, List.of(roles), List.of()));
    }

    private int statusOf(String method, String path, Cookie... cookies) throws Exception {
        var builder = request(HttpMethod.valueOf(method), path);
        if (cookies.length > 0) {
            builder.cookie(cookies);
        }
        return mockMvc.perform(builder).andReturn().getResponse().getStatus();
    }

    private void assertPassesSecurity(String method, String path, Cookie cookie) throws Exception {
        int status = statusOf(method, path, cookie);
        assertTrue(status != 401 && status != 403, method + " " + path + " bị chặn: " + status);
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
            "GET, /api/v1/carts/cart_list", "GET, /api/v1/carts/count", "POST, /api/v1/carts/items",
            "PATCH, /api/v1/carts/selection", "POST, /api/v1/carts/validate",
            "DELETE, /api/v1/carts/items/CP-1", "DELETE, /api/v1/carts/items",
            "GET, /api/v1/carts/vouchers", "POST, /api/v1/carts/vouchers",
            "GET, /api/v1/payments/options",
            "GET, /api/v1/user/addresses", "POST, /api/v1/user/addresses", "GET, /api/v1/user/addresses/ADDR-001",
            "PUT, /api/v1/user/addresses/ADDR-001", "PATCH, /api/v1/user/addresses/ADDR-001/default", "DELETE, /api/v1/user/addresses/ADDR-001",
            "POST, /api/v1/payments/checkouts", "GET, /api/v1/payments/checkouts/current",
            "GET, /api/v1/payments/checkouts/abc", "PUT, /api/v1/payments/checkouts/abc/voucher",
            "DELETE, /api/v1/payments/checkouts/abc/voucher", "POST, /api/v1/payments/checkouts/abc/pay",
            "GET, /api/v1/payments/ghn/locations/provinces",
            "POST, /api/v1/bids/place-bid",
            "PUT, /api/v1/auto-bids/1", "GET, /api/v1/auto-bids/1", "DELETE, /api/v1/auto-bids/1",
            "GET, /api/v1/deposits/requirement", "POST, /api/v1/deposits/register",
            "GET, /api/v1/wallet", "POST, /api/v1/wallet/topups", "POST, /api/v1/wallet/topups/return",
            "GET, /api/v1/wallet/topups/abc",
            "POST, /api/v1/watchlist", "DELETE, /api/v1/watchlist/1",
            "POST, /api/v1/auction/create_auction", "POST, /api/v1/auction/auction_create",
            "PUT, /api/v1/auction/update_auction/1", "PUT, /api/v1/auction/auction_update/1",
            "PATCH, /api/v1/auction/cancel_auction/1", "PATCH, /api/v1/auction/auction_cancel/1"
    })
    @DisplayName("Endpoint bị chặn: STAFF 403, anonymous 401, các role khác và STAFF kèm role khác vẫn qua")
    void blockedOnlyForStaffOnlyAccounts(String method, String path) throws Exception {
        assertEquals(403, statusOf(method, path, tokenOf("STAFF")));
        assertEquals(401, statusOf(method, path));
        assertPassesSecurity(method, path, tokenOf("BUYER"));
        assertPassesSecurity(method, path, tokenOf("ADMIN"));
        assertPassesSecurity(method, path, tokenOf("STAFF", "BUYER"));
        // SCRUM-519: place-bid có @BlockSeller (BidController được nạp trong test này) nên SELLER nhận 403;
        // phần chặn SELLER test ở SellerBuyerFeatureSecurityTest. Đường dẫn khác không có controller ở đây.
        if (!"/api/v1/bids/place-bid".equals(path)) {
            assertPassesSecurity(method, path, tokenOf("SELLER"));
            assertPassesSecurity(method, path, tokenOf("STAFF", "SELLER"));
        }
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
            "GET, /api/v1/auth/me", "POST, /api/v1/auth/logout",                  // AUTH.LOGOUT
            "GET, /api/v1/profile/me", "PUT, /api/v1/profile/me",                 // PROFILE.VIEW, PROFILE.UPDATE
            "GET, /api/v1/auction/auction_detail/1", "GET, /api/v1/auction/1/detail",
            "GET, /api/v1/auction/detail/1", "POST, /api/v1/auction/1/view",      // AUCTION.VIEW
            "GET, /api/v1/auction/auction_list", "GET, /api/v1/auction/recent_results",
            "GET, /api/v1/auction/home_stats",                                    // AUCTION.LIST
            "GET, /api/v1/product/1", "GET, /api/v1/product/1/images",            // PRODUCT.VIEW
            "GET, /api/v1/category/category_list",                                // CATEGORY.LIST
            "GET, /api/v1/bids",                                                  // AUCTION.VIEW_BID_HISTORY
            "POST, /api/v1/payments/checkouts/abc/shipping-quote",                // SHIPPING.QUOTE
            "GET, /api/v1/payments/checkouts/abc/shipment"                        // SHIPPING.VIEW_SHIPMENT
    })
    @DisplayName("Endpoint SRS cấp cho Support Staff: STAFF qua được security")
    void staffReachesGrantedEndpoints(String method, String path) throws Exception {
        assertPassesSecurity(method, path, tokenOf("STAFF"));
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
            "GET, /api/v1/auction/auction_detail/AUC-001", "GET, /api/v1/auction/auction_detail/1",
            "GET, /api/v1/product/PRD-001", "GET, /api/v1/product/1"
    })
    @DisplayName("Trang khách: anonymous xem được chi tiết phiên đấu giá và sản phẩm")
    void anonymousReachesPublicDetail(String method, String path) throws Exception {
        int status = statusOf(method, path);
        assertTrue(status != 401 && status != 403, method + " " + path + " bị chặn: " + status);
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
            "GET, /api/v1/bids",                       // lịch sử trả giá: phải đăng nhập
            "GET, /api/v1/product/1/images",           // ảnh phía seller
            "GET, /api/v1/product/my_products",        // khớp cả "/api/v1/product/*" -> rule SELLER phải thắng
            "PUT, /api/v1/product/1", "DELETE, /api/v1/product/1"
    })
    @DisplayName("Trang khách: anonymous vẫn bị chặn ở lịch sử giá, ảnh seller và thao tác ghi sản phẩm")
    void anonymousStillBlocked(String method, String path) throws Exception {
        assertEquals(401, statusOf(method, path));
    }

    @Test
    @DisplayName("GET /product/my_products: BUYER vẫn 403 dù GET /product/* đã mở cho khách")
    void myProductsStaysSellerOnly() throws Exception {
        assertEquals(403, statusOf("GET", "/api/v1/product/my_products", tokenOf("BUYER")));
        assertPassesSecurity("GET", "/api/v1/product/my_products", tokenOf("SELLER"));
    }

    @Test
    @DisplayName("STAFF đặt giá: 403 và không chạm tới service")
    void staffBidIsRefusedBeforeService() throws Exception {
        mockMvc.perform(post("/api/v1/bids/place-bid").cookie(tokenOf("STAFF"))
                        .contentType(MediaType.APPLICATION_JSON).content(BID_BODY))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Access denied"));
        verify(bidPlacementService, never()).placeBid(any(), any(), any());
    }

    @Test
    @DisplayName("BUYER và STAFF + BUYER đặt giá: tới được service")
    void buyerBidReachesService() throws Exception {
        // placeBid trả PlaceResult (201 khi bid mới); mock mặc định trả null sẽ NPE trong controller
        when(bidPlacementService.placeBid(any(), any(), any())).thenReturn(new BidPlacementService.PlaceResult(null, true));
        mockMvc.perform(post("/api/v1/bids/place-bid").cookie(tokenOf("BUYER"))
                        .contentType(MediaType.APPLICATION_JSON).content(BID_BODY))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/bids/place-bid").cookie(tokenOf("STAFF", "BUYER"))
                        .contentType(MediaType.APPLICATION_JSON).content(BID_BODY))
                .andExpect(status().isCreated());
        verify(bidPlacementService, times(2)).placeBid(any(), any(), any());
    }
}
