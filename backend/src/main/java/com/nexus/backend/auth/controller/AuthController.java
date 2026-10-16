package com.nexus.backend.auth.controller;

import com.nexus.backend.auth.dto.request.LoginRequest;
import com.nexus.backend.auth.dto.response.LoginResponse;
import com.nexus.backend.auth.dto.response.UserResponse;
import com.nexus.backend.auth.service.AuthService;
import com.nexus.backend.auth.service.AuthService.AuthResult;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.MessageResponse;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint: /api/v1/auth — đăng nhập/đăng xuất bằng JWT đặt trong HttpOnly cookie. */
@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Auth", description = "Đăng nhập, đăng xuất, phiên hiện tại, làm mới token")
public class AuthController {

    private final AuthService authService;
    private final AuthCookieFactory cookies;

    public AuthController(AuthService authService, AuthCookieFactory cookies) {
        this.authService = authService;
        this.cookies = cookies;
    }

    @Operation(summary = "Đăng nhập — server set access_token + refresh_token vào HttpOnly cookie")
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request) {
        AuthResult result = authService.login(body, request.getRemoteAddr());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookies.accessCookie(result.accessToken()).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.refreshCookie(result.refreshToken()).toString())
                .body(new LoginResponse(result.user()));
    }

    @Operation(summary = "Phiên hiện tại (đọc từ cookie access_token)")
    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal AuthenticatedUser principal) {
        return authService.me(principal.userId());
    }

    @Operation(summary = "Cấp access token mới từ refresh token trong cookie (xoay vòng refresh token)")
    @PostMapping("/refresh")
    public ResponseEntity<Void> refresh(
            @CookieValue(name = AuthCookieFactory.REFRESH_COOKIE, required = false) String refreshToken) {
        if (refreshToken == null) {
            throw ApiException.unauthorized("Refresh token invalid or expired");
        }
        AuthResult result = authService.refresh(refreshToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookies.accessCookie(result.accessToken()).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.refreshCookie(result.refreshToken()).toString())
                .build();
    }

    /**
     * Logout luôn xoá cả 2 cookie (kể cả khi trả 401, để dọn cookie rác).
     * Endpoint này public ở SecurityConfig vì access token (15 phút) có thể đã hết hạn trong khi refresh token
     * vẫn còn: nếu bắt buộc access token, người dùng bấm Đăng xuất sẽ bị 401, refresh token KHÔNG bị thu hồi
     * và lần tải trang sau FE tự refresh => đăng nhập lại ngoài ý muốn.
     * Chỉ trả 401 khi request không có phiên nào (không access token hợp lệ và không refresh token hợp lệ).
     */
    @Operation(summary = "Đăng xuất — thu hồi refresh token và xoá cookie")
    @PostMapping("/logout")
    public ResponseEntity<MessageResponse> logout(
            @CookieValue(name = AuthCookieFactory.REFRESH_COOKIE, required = false) String refreshToken,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        boolean hadSession = authService.logout(refreshToken, principal != null);
        return ResponseEntity.status(hadSession ? HttpStatus.OK : HttpStatus.UNAUTHORIZED)
                .header(HttpHeaders.SET_COOKIE, cookies.clearAccessCookie().toString())
                .header(HttpHeaders.SET_COOKIE, cookies.clearRefreshCookie().toString())
                .body(new MessageResponse(hadSession ? "Logout successful" : "Not authenticated"));
    }
}
