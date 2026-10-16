package com.nexus.backend.common.security;

import com.nexus.backend.common.config.AuthProperties;
import java.time.Duration;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/**
 * Tạo cookie chứa JWT. Cả hai cookie đều HttpOnly (JavaScript không đọc được => chống XSS lấy cắp token).
 * <ul>
 *   <li>access_token : Path=/ (gửi kèm mọi request, kể cả WebSocket)</li>
 *   <li>refresh_token: Path=/api/v1/auth (chỉ gửi tới nhóm endpoint auth, giảm bề mặt lộ token)</li>
 * </ul>
 * Khi xoá cookie phải dùng đúng Path/Domain lúc tạo, nếu không trình duyệt sẽ không xoá.
 */
@Component
public class AuthCookieFactory {

    public static final String ACCESS_COOKIE = "access_token";
    public static final String REFRESH_COOKIE = "refresh_token";

    /** Phải trùng @RequestMapping của AuthController. */
    private static final String ACCESS_PATH = "/";
    private static final String REFRESH_PATH = "/api/v1/auth";

    private final AuthProperties props;

    public AuthCookieFactory(AuthProperties props) {
        this.props = props;
    }

    public ResponseCookie accessCookie(String token) {
        return build(ACCESS_COOKIE, token, ACCESS_PATH, props.jwt().accessTokenTtl());
    }

    public ResponseCookie refreshCookie(String token) {
        return build(REFRESH_COOKIE, token, REFRESH_PATH, props.jwt().refreshTokenTtl());
    }

    /** Max-Age=0 => trình duyệt xoá cookie ngay. */
    public ResponseCookie clearAccessCookie() {
        return build(ACCESS_COOKIE, "", ACCESS_PATH, Duration.ZERO);
    }

    public ResponseCookie clearRefreshCookie() {
        return build(REFRESH_COOKIE, "", REFRESH_PATH, Duration.ZERO);
    }

    private ResponseCookie build(String name, String value, String path, Duration maxAge) {
        AuthProperties.Cookie cfg = props.cookie();
        ResponseCookie.ResponseCookieBuilder builder = ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(cfg.secure())
                .sameSite(cfg.sameSite())
                .path(path)
                .maxAge(maxAge);
        if (StringUtils.hasText(cfg.domain())) {
            builder.domain(cfg.domain());
        }
        return builder.build();
    }
}
