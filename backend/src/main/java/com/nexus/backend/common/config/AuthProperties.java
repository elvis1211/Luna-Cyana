package com.nexus.backend.common.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cấu hình bảo mật đọc từ app.security.* trong application.yml.
 */
@ConfigurationProperties(prefix = "app.security")
public record AuthProperties(Jwt jwt, Cookie cookie, Login login) {

    /** Cấu hình JWT: khoá ký HS256, issuer và thời gian sống của 2 loại token. */
    public record Jwt(String secret, String issuer, Duration accessTokenTtl, Duration refreshTokenTtl) {
    }

    /** Thuộc tính của cookie chứa token. */
    public record Cookie(boolean secure, String sameSite, String domain) {
    }

    /** Giới hạn đăng nhập sai liên tiếp. */
    public record Login(int maxFailedAttempts, Duration lockDuration) {
    }
}
