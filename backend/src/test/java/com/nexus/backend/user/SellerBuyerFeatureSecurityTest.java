package com.nexus.backend.user;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.reset;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import com.nexus.backend.auctiondeposit.controller.DepositController;
import com.nexus.backend.auctiondeposit.service.DepositService;
import com.nexus.backend.autobid.controller.AutoBidController;
import com.nexus.backend.autobid.service.AutoBidService;
import com.nexus.backend.bid.controller.BidController;
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.bid.service.BidRateLimiter;
import com.nexus.backend.bid.service.BidService;
import com.nexus.backend.cart.controller.CartController;
import com.nexus.backend.cart.service.CartService;
import com.nexus.backend.common.config.ProductImageResourceResolver;
import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.wallet.controller.BuyerWalletController;
import com.nexus.backend.wallet.service.WalletTopupService;
import com.nexus.backend.watchlist.controller.WatchlistController;
import com.nexus.backend.watchlist.service.WatchlistService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * SCRUM-519 (S-14, D10, AC-03/AC-04): tài khoản SELLER bị 403 ở API nạp tiền ví, cọc, đặt giá, auto-bid,
 * giỏ hàng, theo dõi (@BlockSeller); BUYER và ADMIN vẫn tới được service.
 * Filter chain và JWT thật (cookie), service mock. Body hợp lệ vì @Valid chạy trước @PreAuthorize:
 * body sai sẽ ra 400 trước khi kịp kiểm tra quyền.
 */
@WebMvcTest(controllers = {BidController.class, AutoBidController.class, DepositController.class,
        BuyerWalletController.class, CartController.class, WatchlistController.class})
@Import({SecurityConfig.class, JwtService.class, SellerBuyerFeatureSecurityTest.WebSecurity.class})
class SellerBuyerFeatureSecurityTest {

    /** Test slice không nạp auto-config của Spring Security nên phải bật HttpSecurity ở đây. */
    @EnableWebSecurity
    static class WebSecurity {
    }

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private BidService bidService;
    @MockitoBean
    private BidPlacementService bidPlacementService;
    @MockitoBean
    private BidRateLimiter bidRateLimiter;
    @MockitoBean
    private AutoBidService autoBidService;
    @MockitoBean
    private DepositService depositService;
    @MockitoBean
    private WalletTopupService walletTopupService;
    @MockitoBean
    private CartService cartService;
    @MockitoBean
    private WatchlistService watchlistService;
    /** WebConfig cần bean này; web slice không tự nạp nên mock. */
    @MockitoBean
    private ProductImageResourceResolver productImageResourceResolver;

    @BeforeEach
    void resetMocks() {
        reset(services());
    }

    private Object[] services() {
        return new Object[] {bidService, bidPlacementService, bidRateLimiter, autoBidService, depositService,
                walletTopupService, cartService, watchlistService};
    }

    private boolean anyServiceCalled() {
        return Stream.of(services()).anyMatch(m -> !mockingDetails(m).getInvocations().isEmpty());
    }

    private Cookie tokenOf(String... roles) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwtService.createAccessToken(1L, List.of(roles), List.of()));
    }

    /**
     * Mã HTTP của request. Service mock trả null nên controller có thể ném lỗi sau khi đã qua phân quyền:
     * khi đó trả -1 ("đã vào tới controller"), khác 401/403.
     */
    private int statusOf(String method, String path, String body, Cookie cookie) {
        MockHttpServletRequestBuilder builder = request(HttpMethod.valueOf(method), path).cookie(cookie)
                .header("Idempotency-Key", UUID.randomUUID().toString());
        if (body != null && !body.isBlank()) {
            builder.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        try {
            return mockMvc.perform(builder).andReturn().getResponse().getStatus();
        } catch (Exception reachedController) {
            return -1;
        }
    }

    // reachesService=false: endpoint trả lỗi cố định mà không gọi service (POST /carts/vouchers)
    @ParameterizedTest(name = "{0} {1}")
    @CsvSource(delimiter = '|', value = {
            // Ví: nạp tiền
            "POST   | /api/v1/wallet/topups            | {\"amount\":100000}                                   | true",
            "POST   | /api/v1/wallet/topups/return     | {\"vnp_TxnRef\":\"TOP-1\"}                             | true",
            "GET    | /api/v1/wallet/topups/TOP-1      |                                                       | true",
            // Đặt giá, cọc, auto-bid
            "POST   | /api/v1/bids/place-bid           | {\"auction_id\":\"AUC-001\",\"bid_amount\":1000000}     | true",
            "POST   | /api/v1/deposits/register        | {\"auction_id\":\"AUC-001\"}                           | true",
            "PUT    | /api/v1/auto-bids/AUC-001        | {\"max_bid_amount\":5000000}                           | true",
            "GET    | /api/v1/auto-bids/AUC-001        |                                                       | true",
            "DELETE | /api/v1/auto-bids/AUC-001        |                                                       | true",
            // Giỏ hàng
            "GET    | /api/v1/carts/cart_list          |                                                       | true",
            "GET    | /api/v1/carts/count              |                                                       | true",
            "POST   | /api/v1/carts/items              | {\"product_id\":\"PRD-001\",\"quantity\":1}             | true",
            "DELETE | /api/v1/carts/items/CP-1         |                                                       | true",
            "DELETE | /api/v1/carts/items?selected=true |                                                      | true",
            "PATCH  | /api/v1/carts/selection          | {\"is_selected\":true,\"cart_product_ids\":[\"CP-1\"]}  | true",
            "POST   | /api/v1/carts/validate           |                                                       | true",
            "GET    | /api/v1/carts/vouchers           |                                                       | true",
            "POST   | /api/v1/carts/vouchers           |                                                       | false",
            // Theo dõi
            "POST   | /api/v1/watchlist                | {\"auction_id\":\"AUC-001\"}                           | true",
            "DELETE | /api/v1/watchlist/AUC-001        |                                                       | true"
    })
    @DisplayName("SELLER 403 và không chạm service; BUYER, ADMIN tới được controller/service")
    void sellerBlockedBuyerAndAdminAllowed(String method, String path, String body, boolean reachesService) {
        assertEquals(403, statusOf(method, path, body, tokenOf("SELLER")), "SELLER " + method + " " + path);
        assertFalse(anyServiceCalled(), "SELLER không được chạm tới service: " + method + " " + path);

        for (String role : List.of("BUYER", "ADMIN")) {
            reset(services());
            int status = statusOf(method, path, body, tokenOf(role));
            assertNotEquals(401, status, role + " " + method + " " + path);
            assertNotEquals(403, status, role + " " + method + " " + path);
            if (reachesService) {
                assertTrue(anyServiceCalled(), role + " phải tới được service: " + method + " " + path);
            }
        }
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource(delimiter = '|', value = {
            "POST | /api/v1/bids/place-bid    | {\"auction_id\":\"AUC-001\",\"bid_amount\":1000000}",
            "POST | /api/v1/wallet/topups     | {\"amount\":100000}",
            "POST | /api/v1/carts/items       | {\"product_id\":\"PRD-001\",\"quantity\":1}",
            "POST | /api/v1/watchlist         | {\"auction_id\":\"AUC-001\"}"
    })
    @DisplayName("SELLER kèm role khác (trừ ADMIN) vẫn 403; SELLER + ADMIN qua")
    void sellerWithOtherRoles(String method, String path, String body) {
        assertEquals(403, statusOf(method, path, body, tokenOf("SELLER", "BUYER")));
        assertEquals(403, statusOf(method, path, body, tokenOf("STAFF", "SELLER")));
        int admin = statusOf(method, path, body, tokenOf("SELLER", "ADMIN"));
        assertTrue(admin != 401 && admin != 403, "SELLER + ADMIN bị chặn: " + admin);
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource(delimiter = '|', value = {
            "GET | /api/v1/wallet",                       // xem số dư ví: không phải nạp tiền
            "GET | /api/v1/bids/me/summary",              // đọc, không đặt giá
            "GET | /api/v1/deposits/requirement?auction_id=AUC-001"
    })
    @DisplayName("Endpoint chỉ đọc ngoài phạm vi chặn: SELLER vẫn qua phân quyền")
    void sellerReadOnlyEndpointsUnchanged(String method, String path) {
        int status = statusOf(method, path, null, tokenOf("SELLER"));
        assertTrue(status != 401 && status != 403, method + " " + path + " bị chặn: " + status);
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource(delimiter = '|', value = {
            "POST | /api/v1/bids/place-bid | {\"auction_id\":\"AUC-001\",\"bid_amount\":1000000}",
            "POST | /api/v1/carts/items    | {\"product_id\":\"PRD-001\",\"quantity\":1}"
    })
    @DisplayName("Chưa đăng nhập vẫn 401")
    void anonymousStill401(String method, String path, String body) throws Exception {
        int status = mockMvc.perform(request(HttpMethod.valueOf(method), path)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andReturn().getResponse().getStatus();
        assertEquals(401, status);
    }
}
