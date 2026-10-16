package com.nexus.backend.auth.service.impl;

import com.nexus.backend.auth.dto.request.LoginRequest;
import com.nexus.backend.auth.dto.response.UserResponse;
import com.nexus.backend.auth.repository.RefreshTokenRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.auth.service.AuthService;
import com.nexus.backend.auth.service.LoginAttemptService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.entity.RefreshToken;
import com.nexus.backend.entity.User;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.TreeSet;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthServiceImpl implements AuthService {

    /** bcrypt chỉ xét 72 byte đầu của mật khẩu. */
    private static final int BCRYPT_MAX_PASSWORD_BYTES = 72;

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;
    private final LoginAttemptService loginAttempts;

    /**
     * Hash giả dùng khi email không tồn tại: vẫn chạy bcrypt một lần để thời gian phản hồi
     * của "email không tồn tại" và "sai mật khẩu" tương đương — không lộ email nào đã đăng ký.
     */
    private final String dummyHash;

    public AuthServiceImpl(UserRepository userRepository,
                           RefreshTokenRepository refreshTokenRepository,
                           JwtService jwtService,
                           PasswordEncoder passwordEncoder,
                           LoginAttemptService loginAttempts) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.jwtService = jwtService;
        this.passwordEncoder = passwordEncoder;
        this.loginAttempts = loginAttempts;
        this.dummyHash = passwordEncoder.encode("nexus-dummy-password");
    }

    // ------------------------------------------------------------------ login

    @Override
    public AuthResult login(LoginRequest request, String clientIp) {
        String mail = request.userMail().trim().toLowerCase(Locale.ROOT);
        String attemptKey = mail + "|" + clientIp;

        if (loginAttempts.isLocked(attemptKey)) {
            throw tooManyAttempts();
        }

        User user = userRepository.findByUserMailIgnoreCase(mail).orElse(null);
        boolean passwordOk = passwordMatches(request.password(), user != null ? user.getPassword() : dummyHash);
        if (user == null || !passwordOk) {
            if (loginAttempts.recordFailure(attemptKey)) {
                throw tooManyAttempts(); // chính lần sai này làm vượt ngưỡng
            }
            throw ApiException.unauthorized("Incorrect email or password");
        }

        loginAttempts.reset(attemptKey);
        assertAccountUsable(user);
        return issueTokens(user);
    }

    // ---------------------------------------------------------------- refresh

    @Override
    @Transactional
    public AuthResult refresh(String refreshToken) {
        Jwt jwt = jwtService.parse(refreshToken, JwtService.TYPE_REFRESH)
                .orElseThrow(() -> ApiException.unauthorized("Refresh token invalid or expired"));

        // Thu hồi token cũ trước (xoay vòng). 0 dòng => token đã bị thu hồi / không có trong DB / hết hạn.
        int revoked = refreshTokenRepository.revokeIfActive(JwtService.sha256Hex(refreshToken), OffsetDateTime.now());
        if (revoked == 0) {
            throw ApiException.unauthorized("Refresh token invalid, expired or revoked");
        }

        User user = userRepository.findById(userIdOf(jwt))
                .orElseThrow(() -> ApiException.unauthorized("Refresh token invalid or expired"));
        return issueTokens(user);
    }

    // ----------------------------------------------------------------- logout

    @Override
    @Transactional
    public boolean logout(String refreshToken, boolean accessAuthenticated) {
        boolean refreshValid = false;
        if (refreshToken != null && jwtService.parse(refreshToken, JwtService.TYPE_REFRESH).isPresent()) {
            refreshValid = true;
            // Idempotent: token đã thu hồi sẵn thì UPDATE không ảnh hưởng dòng nào, vẫn coi là logout thành công
            refreshTokenRepository.revokeIfActive(JwtService.sha256Hex(refreshToken), OffsetDateTime.now());
        }
        return accessAuthenticated || refreshValid;
    }

    // --------------------------------------------------------------------- me

    @Override
    @Transactional(readOnly = true)
    public UserResponse me(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.unauthorized("Not authenticated"));
        return toResponse(user, loadRoles(userId), loadPermissions(userId));
    }

    // ---------------------------------------------------------------- helpers

    /** Tạo access + refresh token, lưu hash của refresh token vào identity.refresh_token. */
    private AuthResult issueTokens(User user) {
        Long userId = user.getUserId();
        List<String> roles = loadRoles(userId);
        List<String> permissions = loadPermissions(userId);

        String accessToken = jwtService.createAccessToken(userId, roles, permissions);
        JwtService.IssuedToken refresh = jwtService.createRefreshToken(userId);

        RefreshToken entity = new RefreshToken();
        entity.setUser(user);
        entity.setTokenHash(JwtService.sha256Hex(refresh.value()));
        entity.setExpiresAt(OffsetDateTime.ofInstant(refresh.expiresAt(), ZoneOffset.UTC));
        entity.setCreatedAt(OffsetDateTime.now());
        refreshTokenRepository.save(entity);

        // Response của login/refresh không kèm permissions (FE lấy qua /me) => truyền null để ẩn khỏi JSON
        return new AuthResult(toResponse(user, roles, null), accessToken, refresh.value());
    }

    private List<String> loadRoles(Long userId) {
        return userRepository.findRoleNamesByUserId(userId);
    }

    /** Permission từ role + permission gán trực tiếp, loại trùng và sắp xếp ổn định. */
    private List<String> loadPermissions(Long userId) {
        TreeSet<String> codes = new TreeSet<>(userRepository.findRolePermissionCodesByUserId(userId));
        codes.addAll(userRepository.findDirectPermissionCodesByUserId(userId));
        return new ArrayList<>(codes);
    }

    private UserResponse toResponse(User user, List<String> roles, List<String> permissions) {
        return new UserResponse(user.getUserId(), user.getUserName(), user.getUserMail(), roles, permissions);
    }

    private boolean passwordMatches(String rawPassword, String hash) {
        if (rawPassword.getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_PASSWORD_BYTES) {
            return false;
        }
        return passwordEncoder.matches(rawPassword, hash);
    }

    private Long userIdOf(Jwt jwt) {
        try {
            return Long.valueOf(jwt.getSubject());
        } catch (NumberFormatException ex) {
            throw ApiException.unauthorized("Refresh token invalid or expired");
        }
    }

    private ApiException tooManyAttempts() {
        return new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many failed login attempts. Please try again later");
    }

    /**
     * TODO (403 "Account not verified / locked"): bảng identity.users hiện CHƯA có cột trạng thái
     * (đã xác thực OTP chưa / bị khoá không), nên chưa thể kiểm tra ở đây.
     * Khi làm Register + Verify OTP, thêm cột (vd: is_verified, is_locked) rồi ném:
     *   throw new ApiException(HttpStatus.FORBIDDEN, "Account not verified");
     */
    private void assertAccountUsable(User user) {
        // chưa có dữ liệu để kiểm tra
    }
}
