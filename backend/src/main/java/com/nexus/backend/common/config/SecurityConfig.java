package com.nexus.backend.common.config;

import com.nexus.backend.common.security.JwtAuthenticationFilter;
import com.nexus.backend.common.security.JwtService;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Cấu hình Spring Security: stateless, xác thực bằng JWT trong HttpOnly cookie.
 * Phân quyền 3 lớp (S-01): Role -> Nhóm Staff -> Quyền kèm phạm vi. Rule ở đây và @PreAuthorize kiểm tra theo quyền,
 * không theo tên nhóm; phạm vi ALL kiểm tra bằng StaffScope.hasAllScope.
 */
@Configuration
@EnableMethodSecurity
@EnableConfigurationProperties(AuthProperties.class)
public class SecurityConfig {

    /**
     * Endpoint KHÔNG cần đăng nhập. Mọi endpoint khác mặc định YÊU CẦU đăng nhập (deny-by-default).
     * Khi thêm API công khai (vd: xem danh sách auction cho khách) thì bổ sung đường dẫn vào đây.
     * Lưu ý: /logout và /refresh để public vì tự kiểm tra cookie bên trong (xem AuthController).
     */
    private static final String[] PUBLIC_ENDPOINTS = {
            "/api/v1/auth/login",
            "/api/v1/auth/refresh",
            "/api/v1/auth/logout",
            "/api/v1/auth/register",
            "/api/v1/auth/verify-otp",
            "/api/v1/auth/resend-otp",
            "/api/v1/auth/forgot-password",
            "/api/v1/auth/reset-password",
            "/api/v1/auction/auction_list",                      // Live Auctions: khách chưa đăng nhập vẫn xem được
            "/api/v1/auction/auction_tabs",                      // Act-03: số lot theo tab
            "/api/v1/auction/auction_price_range",               // Act-03: phạm vi giá có thể đấu
            "/api/v1/auction/trending_lots",                     // Trang chủ: Trending Lots
            "/api/v1/category/category_list",                    // Act-03: dropdown lọc theo danh mục
            "/error",                                            // nếu không mở, lỗi 500 sẽ bị che thành 401
            "/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**" // Swagger UI (springdoc)
    };

    /**
     * Endpoint mà bảng Privileges List trong SRS không cấp cho Support Staff (hoặc không có privilege tương ứng, vd: wallet).
     * Chỉ chặn tài khoản CHỈ có role STAFF, role khác không bị ảnh hưởng (xem notStaffOnly).
     */
    private static final String[] STAFF_BLOCKED_ENDPOINTS = {
            "/api/v1/auctions/*/buy-now",                         // SCRUM-548: same buyer restrictions as bidding
            "/api/v1/carts/**",                                  // CART.*
            "/api/v1/orders", "/api/v1/orders/*",                // đơn mua của Buyer (gồm POST đặt mua, /orders/quote)
            "/api/v1/orders/*/vnpay-payment",                    // thanh toán lại VNPAY đơn bán giá cố định
            "/api/v1/orders/*/lifecycle", "/api/v1/orders/*/cancel-request", // vòng đời đơn Mua trên sàn của Buyer
            "/api/v1/orders/*/confirm-received",                 // Buyer xác nhận đã nhận hàng
            "/api/v1/payments/options",                          // CHECKOUT.START
            "/api/v1/payments/checkouts",
            "/api/v1/payments/checkouts/*",
            "/api/v1/payments/checkouts/*/voucher",
            "/api/v1/payments/checkouts/*/pay",
            "/api/v1/user/addresses", "/api/v1/user/addresses/**", // sổ địa chỉ buyer
            "/api/v1/payments/ghn/**",                           // tra địa chỉ cho checkout, không có privilege riêng
            "/api/v1/bids/place-bid",                            // AUCTION.BID
            "/api/v1/auto-bids/**",
            "/api/v1/deposits/**",                               // cọc để đặt giá, không có privilege riêng
            "/api/v1/wallet/**",                                 // không có privilege trong SRS
            "/api/v1/watchlist/**",                              // không có privilege trong SRS
            "/api/v1/auction/create_auction", "/api/v1/auction/auction_create",        // AUCTION.CREATE
            "/api/v1/auction/update_auction/*", "/api/v1/auction/auction_update/*",    // AUCTION.UPDATE
            "/api/v1/auction/cancel_auction/*", "/api/v1/auction/auction_cancel/*"     // AUCTION.CANCEL
    };

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, JwtService jwtService) throws Exception {
        http
                .cors(Customizer.withDefaults()) // dùng bean CorsConfigurationSource trong CorsConfig
                // Tắt CSRF token vì API stateless; chống CSRF dựa vào cookie SameSite + CORS giới hạn origin
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable) // logout do AuthController xử lý
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/v1/payments/vnpay/ipn").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/product/product_list").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/sellers/*/profile").permitAll() // trang cửa hàng công khai
                        .requestMatchers(PUBLIC_ENDPOINTS).permitAll()
                        .requestMatchers(HttpMethod.GET, "/images/**").permitAll() // resolver checks product access
                        .requestMatchers(HttpMethod.HEAD, "/images/**").permitAll()
                        // Inventory của seller: chỉ role SELLER
                        .requestMatchers(HttpMethod.GET, "/api/v1/product/my_products").hasRole("SELLER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/product/create_product").hasRole("SELLER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/product/*/images", "/api/v1/product/*/revision-images").hasRole("SELLER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/product/*/submit-review").hasRole("SELLER")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/product/*").hasRole("SELLER")
                        .requestMatchers(HttpMethod.DELETE, "/api/v1/product/*").hasRole("SELLER")
                        // Trang khách: xem chi tiết phiên đấu giá và sản phẩm (chỉ đọc). Phải nằm SAU rule
                        // GET /product/my_products ở trên, vì "/api/v1/product/*" cũng khớp đường dẫn đó.
                        // Lịch sử trả giá (/bids) và ảnh của seller (/product/{id}/images) vẫn cần đăng nhập.
                        .requestMatchers(HttpMethod.GET, "/api/v1/auction/auction_detail/*",
                                "/api/v1/auction/*/detail", "/api/v1/auction/detail/*", "/api/v1/product/*").permitAll()
                        // Kiểm duyệt đấu giá: theo quyền AUCTION.* — Staff có qua nhóm AUCTION, Admin qua role
                        .requestMatchers(HttpMethod.GET, "/api/v1/staff/auctions/dashboard").hasAuthority("AUCTION.VIEW")
                        .requestMatchers(HttpMethod.POST, "/api/v1/staff/auctions/*/bid-increment").hasAuthority("AUCTION.APPROVE")
                        .requestMatchers(HttpMethod.POST, "/api/v1/staff/auctions/*/approve").hasAuthority("AUCTION.APPROVE")
                        .requestMatchers(HttpMethod.POST, "/api/v1/staff/auctions/*/reject").hasAuthority("AUCTION.REJECT")
                        .requestMatchers(HttpMethod.GET, "/api/v1/staff/auctions", "/api/v1/staff/auctions/**").hasAuthority("AUCTION.REVIEW")
                        // Staff console: STAFF và ADMIN; khu vực admin: chỉ ADMIN
                        .requestMatchers("/api/v1/staff/**").hasAnyRole("STAFF", "ADMIN")
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/user/create").hasAuthority("USER.CREATE")
                        .requestMatchers(STAFF_BLOCKED_ENDPOINTS).access(notStaffOnly())
                        .anyRequest().authenticated())
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((request, response, e) ->
                                writeJson(response, HttpServletResponse.SC_UNAUTHORIZED, "Not authenticated"))
                        .accessDeniedHandler((request, response, e) ->
                                writeJson(response, HttpServletResponse.SC_FORBIDDEN, "Access denied")))
                .addFilterBefore(new JwtAuthenticationFilter(jwtService), UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public JwtEncoder jwtEncoder(AuthProperties props) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(secretKey(props)));
    }

    @Bean
    public JwtDecoder jwtDecoder(AuthProperties props) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(secretKey(props))
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
        // Mặc định đã kiểm tra hạn dùng (exp/nbf); thêm kiểm tra issuer
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(props.jwt().issuer()));
        return decoder;
    }

    /** Yêu cầu đăng nhập; từ chối tài khoản có STAFF mà không có role nào khác (STAFF + BUYER vẫn qua nhờ BUYER). */
    private static AuthorizationManager<RequestAuthorizationContext> notStaffOnly() {
        return (authentication, context) -> {
            Authentication auth = authentication.get();
            if (auth == null || auth instanceof AnonymousAuthenticationToken || !auth.isAuthenticated()) {
                return new AuthorizationDecision(false); // chưa đăng nhập => 401
            }
            boolean staff = false;
            boolean otherRole = false;
            for (GrantedAuthority authority : auth.getAuthorities()) {
                String name = authority.getAuthority();
                staff |= "ROLE_STAFF".equals(name);
                otherRole |= name != null && name.startsWith("ROLE_") && !"ROLE_STAFF".equals(name);
            }
            return new AuthorizationDecision(!staff || otherRole);
        };
    }

    private static SecretKey secretKey(AuthProperties props) {
        byte[] bytes = props.jwt().secret().getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException(
                    "app.security.jwt.secret phải dài tối thiểu 32 byte (256 bit) cho HS256 — hãy đặt biến môi trường JWT_SECRET");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    private static void writeJson(HttpServletResponse response, int status, String message) throws java.io.IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"message\":\"" + message + "\"}"); // message là hằng số, không cần escape
    }
}
