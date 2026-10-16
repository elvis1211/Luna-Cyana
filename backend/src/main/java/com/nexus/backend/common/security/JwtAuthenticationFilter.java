package com.nexus.backend.common.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.WebUtils;

/**
 * Đọc access token từ cookie "access_token"; nếu hợp lệ thì đặt Authentication vào SecurityContext.
 * Token thiếu/sai/hết hạn thì KHÔNG báo lỗi ở đây — request đi tiếp như người chưa đăng nhập,
 * endpoint cần đăng nhập sẽ tự trả 401 (FE sẽ gọi /auth/refresh).
 *
 * Không đánh dấu @Component: filter được đăng ký thủ công trong SecurityConfig
 * (nếu là bean, Spring Boot sẽ đăng ký thêm lần nữa ở servlet container => chạy 2 lần).
 */
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;

    public JwtAuthenticationFilter(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Cookie cookie = WebUtils.getCookie(request, AuthCookieFactory.ACCESS_COOKIE);
        if (cookie != null) {
            jwtService.parse(cookie.getValue(), JwtService.TYPE_ACCESS).ifPresent(this::authenticate);
        }
        chain.doFilter(request, response);
    }

    private void authenticate(Jwt jwt) {
        Long userId;
        try {
            userId = Long.valueOf(jwt.getSubject());
        } catch (NumberFormatException ex) {
            return; // subject không phải userId => bỏ qua token này
        }

        List<GrantedAuthority> authorities = new ArrayList<>();
        for (String role : claimList(jwt, JwtService.CLAIM_ROLES)) {
            authorities.add(new SimpleGrantedAuthority("ROLE_" + role)); // dùng với hasRole("SELLER")
        }
        for (String permission : claimList(jwt, JwtService.CLAIM_PERMISSIONS)) {
            authorities.add(new SimpleGrantedAuthority(permission));     // dùng với hasAuthority("BID_CREATE")
        }

        UsernamePasswordAuthenticationToken authentication =
                new UsernamePasswordAuthenticationToken(new AuthenticatedUser(userId), null, authorities);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
    }

    private static List<String> claimList(Jwt jwt, String name) {
        List<String> values = jwt.getClaimAsStringList(name);
        return values == null ? List.of() : values;
    }
}
