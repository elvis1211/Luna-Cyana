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
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Cấu hình Spring Security: stateless, xác thực bằng JWT trong HttpOnly cookie.
 */
@Configuration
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
                        .requestMatchers(PUBLIC_ENDPOINTS).permitAll()
                        .requestMatchers(HttpMethod.GET, "/images/**").permitAll() // ảnh công khai (app.storage.image-url-path)
                        // Inventory của seller: chỉ role SELLER
                        .requestMatchers(HttpMethod.GET, "/api/v1/product/my_products").hasRole("SELLER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/product/create_product").hasRole("SELLER")
                        .requestMatchers(HttpMethod.POST, "/api/v1/product/*/images").hasRole("SELLER")
                        .requestMatchers(HttpMethod.DELETE, "/api/v1/product/*").hasRole("SELLER")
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
