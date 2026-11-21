package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.reset;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.nexus.backend.common.config.ProductImageResourceResolver;
import com.nexus.backend.common.config.SecurityConfig;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.order.controller.BuyerOrderController;
import com.nexus.backend.order.controller.SellerOrderController;
import com.nexus.backend.order.service.OrderService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Module đơn hàng, quy tắc 4 của sprint: mỗi API mới có test nhóm bị chặn (403) qua filter chain và JWT thật.
 * Buyer API: SELLER và Staff-only bị 403. Seller API: chỉ SELLER; BUYER, STAFF, ADMIN bị 403. Chưa đăng nhập: 401.
 */
@WebMvcTest(controllers = {BuyerOrderController.class, SellerOrderController.class})
@Import({SecurityConfig.class, JwtService.class, OrderApiSecurityTest.WebSecurity.class})
class OrderApiSecurityTest {

    /** Test slice không nạp auto-config của Spring Security nên phải bật HttpSecurity ở đây. */
    @EnableWebSecurity
    static class WebSecurity {
    }

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtService jwtService;
    @MockitoBean
    private OrderService orderService;
    /** BuyerOrderController có thêm API đặt mua giá cố định. */
    @MockitoBean
    private com.nexus.backend.order.service.DirectOrderService directOrderService;
    /** WebConfig cần bean này; web slice không tự nạp nên mock. */
    @MockitoBean
    private ProductImageResourceResolver productImageResourceResolver;

    @BeforeEach
    void resetService() {
        reset(orderService);
    }

    private Cookie tokenOf(String... roles) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwtService.createAccessToken(1L, List.of(roles), List.of()));
    }

    private int statusOf(String path, Cookie cookie) throws Exception {
        var builder = get(path);
        if (cookie != null) {
            builder.cookie(cookie);
        }
        return mockMvc.perform(builder).andReturn().getResponse().getStatus();
    }

    private boolean serviceCalled() {
        return !mockingDetails(orderService).getInvocations().isEmpty();
    }

    @ParameterizedTest(name = "GET {0}")
    @ValueSource(strings = {"/api/v1/orders", "/api/v1/orders/ORD-001"})
    @DisplayName("Buyer API: SELLER và Staff-only 403, không chạm service; BUYER và ADMIN qua")
    void buyerEndpoints(String path) throws Exception {
        assertEquals(403, statusOf(path, tokenOf("SELLER")));
        assertEquals(403, statusOf(path, tokenOf("STAFF")));
        assertEquals(403, statusOf(path, tokenOf("STAFF", "SELLER")));
        assertTrue(!serviceCalled(), "service không được bị gọi khi bị chặn");
        for (String role : List.of("BUYER", "ADMIN")) {
            int status = statusOf(path, tokenOf(role));
            assertTrue(status != 401 && status != 403, role + " GET " + path + " bị chặn: " + status);
        }
        assertTrue(serviceCalled(), "BUYER phải tới được service");
    }

    @ParameterizedTest(name = "GET {0}")
    @ValueSource(strings = {"/api/v1/seller/orders", "/api/v1/seller/orders/ORD-001"})
    @DisplayName("Seller API: chỉ SELLER; BUYER, STAFF, ADMIN 403 và không chạm service")
    void sellerEndpoints(String path) throws Exception {
        for (String role : List.of("BUYER", "STAFF", "ADMIN")) {
            assertEquals(403, statusOf(path, tokenOf(role)), role + " GET " + path);
        }
        assertTrue(!serviceCalled(), "service không được bị gọi khi bị chặn");
        int status = statusOf(path, tokenOf("SELLER"));
        assertTrue(status != 401 && status != 403, "SELLER bị chặn: " + status);
        assertTrue(serviceCalled(), "SELLER phải tới được service");
    }

    @ParameterizedTest(name = "POST {0}")
    @ValueSource(strings = {"/api/v1/orders", "/api/v1/orders/quote", "/api/v1/orders/ORD-001/vnpay-payment"})
    @DisplayName("Đặt mua giá cố định: SELLER và Staff-only 403, chưa đăng nhập 401, không chạm service")
    void directOrderEndpoints(String path) throws Exception {
        String body = """
                {"product_id":"PRD-1","quantity":1,"payment_method":"COD","expected_total":1000,
                 "address":{"name":"A","phone":"0901234567","street":"1 Le Loi","city":"HCM","district":"Q1","ward":"Ben Nghe"}}""";
        for (String[] roles : List.of(new String[]{"SELLER"}, new String[]{"STAFF"}, new String[]{"STAFF", "SELLER"})) {
            int status = mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                    .cookie(tokenOf(roles)).header("Idempotency-Key", java.util.UUID.randomUUID().toString())
                    .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                    .andReturn().getResponse().getStatus();
            assertEquals(403, status, String.join(",", roles) + " POST " + path);
        }
        int anonymous = mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                .andReturn().getResponse().getStatus();
        assertEquals(401, anonymous);
        assertTrue(mockingDetails(directOrderService).getInvocations().isEmpty(), "service không được bị gọi khi bị chặn");
    }

    @ParameterizedTest(name = "GET {0}")
    @ValueSource(strings = {"/api/v1/orders", "/api/v1/orders/ORD-001", "/api/v1/seller/orders", "/api/v1/seller/orders/ORD-001"})
    @DisplayName("Chưa đăng nhập: 401")
    void anonymous(String path) throws Exception {
        assertEquals(401, statusOf(path, null));
    }
}
