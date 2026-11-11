package com.nexus.backend.auth.service.impl;

import com.nexus.backend.auth.dto.request.ForgotPasswordRequest;
import com.nexus.backend.auth.dto.request.LoginRequest;
import com.nexus.backend.auth.dto.request.RegisterRequest;
import com.nexus.backend.auth.dto.request.ResendOtpRequest;
import com.nexus.backend.auth.dto.request.ResetPasswordRequest;
import com.nexus.backend.auth.dto.request.VerifyOtpRequest;
import com.nexus.backend.auth.dto.response.UserResponse;
import com.nexus.backend.auth.repository.ProfileRepository;
import com.nexus.backend.auth.repository.RefreshTokenRepository;
import com.nexus.backend.auth.repository.RoleRepository;
import com.nexus.backend.auth.repository.RoleUserRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.auth.service.AuthService;
import com.nexus.backend.auth.service.LoginAttemptService;
import com.nexus.backend.auth.service.OtpService;
import com.nexus.backend.auth.service.RegisterRateLimiter;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.common.security.StaffScope;
import com.nexus.backend.auth.entity.OtpPurpose;
import com.nexus.backend.user.entity.Profile;
import com.nexus.backend.auth.entity.RefreshToken;
import com.nexus.backend.role.entity.Role;
import com.nexus.backend.role.entity.RoleUser;
import com.nexus.backend.staffgroup.repository.StaffGroupMemberRepository;
import com.nexus.backend.user.entity.User;
import java.nio.charset.StandardCharsets;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.TreeSet;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthServiceImpl implements AuthService {

    /** bcrypt chỉ xét 72 byte đầu của mật khẩu. */
    private static final int BCRYPT_MAX_PASSWORD_BYTES = 72;

    /** Role mặc định khi đăng ký mà không chọn role (identity.role.role_name). */
    private static final String DEFAULT_ROLE = "BUYER";

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;
    private final LoginAttemptService loginAttempts;
    private final RegisterRateLimiter registerRateLimiter;
    private final RoleRepository roleRepository;
    private final RoleUserRepository roleUserRepository;
    private final ProfileRepository profileRepository;
    private final OtpService otpService;
    private final StaffGroupMemberRepository staffGroupMemberRepository;

    /**
     * Hash giả dùng khi email không tồn tại: vẫn chạy bcrypt một lần để thời gian phản hồi
     * của "email không tồn tại" và "sai mật khẩu" tương đương — không lộ email nào đã đăng ký.
     */
    private final String dummyHash;

    public AuthServiceImpl(UserRepository userRepository,
                           RefreshTokenRepository refreshTokenRepository,
                           JwtService jwtService,
                           PasswordEncoder passwordEncoder,
                           LoginAttemptService loginAttempts,
                           RegisterRateLimiter registerRateLimiter,
                           RoleRepository roleRepository,
                           RoleUserRepository roleUserRepository,
                           ProfileRepository profileRepository,
                           OtpService otpService,
                           StaffGroupMemberRepository staffGroupMemberRepository) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.jwtService = jwtService;
        this.passwordEncoder = passwordEncoder;
        this.loginAttempts = loginAttempts;
        this.registerRateLimiter = registerRateLimiter;
        this.roleRepository = roleRepository;
        this.roleUserRepository = roleUserRepository;
        this.profileRepository = profileRepository;
        this.otpService = otpService;
        this.staffGroupMemberRepository = staffGroupMemberRepository;
        this.dummyHash = passwordEncoder.encode("nexus-dummy-password");
    }

    // --------------------------------------------------------------- register

    @Override
    @Transactional
    public void register(RegisterRequest request, String clientIp) {
        if (!registerRateLimiter.tryAcquire("register:" + clientIp)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many requests. Please try again later");
        }

        if (!request.password().equals(request.confirmPassword())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Passwords do not match");
        }
        if (request.password().getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_PASSWORD_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password is too long (max 72 bytes)");
        }

        // Email lưu dạng chữ thường (login cũng tra cứu theo chữ thường)
        String mail = request.userMail().trim().toLowerCase(Locale.ROOT);
        String userName = request.userName().trim();

        if (userRepository.existsByUserMailIgnoreCase(mail)) {
            throw new ApiException(HttpStatus.CONFLICT, "Email already exists");
        }
        if (userRepository.existsByUserNameIgnoreCase(userName)) {
            throw new ApiException(HttpStatus.CONFLICT, "Username already exists");
        }

        // Role do người dùng chọn (BUYER/SELLER, đã validate ở DTO), không có thì BUYER. Có hiệu lực ngay, không cần duyệt.
        // Thiếu role trong DB là lỗi cấu hình (chưa chạy database/seed_roles.sql) => 500, không phải lỗi của client
        String roleName = request.role() == null || request.role().isBlank() ? DEFAULT_ROLE : request.role();
        Role role = roleRepository.findByRoleName(roleName)
                .orElseThrow(() -> new IllegalStateException(
                        "Role '" + roleName + "' chưa có trong identity.role — hãy chạy database/seed_roles.sql"));

        User user = new User();
        user.setUserName(userName);
        user.setUserMail(mail);
        user.setPassword(passwordEncoder.encode(request.password()));
        user.setGender(request.gender());
        user.setPhoneNumber(request.phoneNumber().trim());
        user.setDateOfBirth(request.dateOfBirth());
        user.setRating(BigDecimal.ZERO);
        user.setVerified(false); // phải xác thực OTP email mới đăng nhập được
        user.setLocked(false);
        try {
            // flush ngay để bắt vi phạm UNIQUE nếu có request khác đăng ký trùng giữa lúc kiểm tra và lúc ghi
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException ex) {
            throw duplicateFrom(ex);
        }

        Profile profile = new Profile();
        profile.setUser(user);
        profile.setFullName(blankToNull(request.fullName()));
        profile.setGender(request.gender());
        profile.setDateOfBirth(request.dateOfBirth());
        profile.setPhoneNumber(user.getPhoneNumber());
        profileRepository.save(profile);

        RoleUser roleUser = new RoleUser();
        roleUser.getId().setRoleId(role.getRoleId());
        roleUser.getId().setUserId(user.getUserId());
        roleUser.setRole(role);
        roleUser.setUser(user);
        roleUserRepository.save(roleUser);

        // Gửi OTP xác thực email (email chỉ được gửi sau khi transaction commit, xem OtpService)
        otpService.issueAndSend(user, OtpPurpose.REGISTER);
    }

    // ------------------------------------------------------------ OTP / password

    @Override
    @Transactional(noRollbackFor = ApiException.class) // giữ lại bộ đếm số lần nhập sai dù trả 400/429
    public void verifyOtp(VerifyOtpRequest request) {
        OtpPurpose purpose = parsePurpose(request.purpose());
        User user = findByMailOrThrow(request.userMail());
        boolean register = purpose == OtpPurpose.REGISTER;
        if (register && user.isVerified()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Account already verified");
        }
        // REGISTER: dùng mã xong là hết. RESET_PASSWORD: chỉ kiểm tra, mã vẫn dùng được cho /reset-password
        otpService.verify(user, purpose, request.otp(), register);
        if (register) {
            user.setVerified(true);
        }
    }

    @Override
    @Transactional
    public void resendOtp(ResendOtpRequest request, String clientIp) {
        if (!registerRateLimiter.tryAcquire("resend:" + clientIp)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many requests. Please try again later");
        }
        if (parsePurpose(request.purpose()) != OtpPurpose.REGISTER) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Use forgot-password to request a password reset code");
        }
        User user = findByMailOrThrow(request.userMail());
        if (user.isVerified()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Account already verified");
        }
        otpService.issueAndSend(user, OtpPurpose.REGISTER);
    }

    @Override
    @Transactional
    public void forgotPassword(ForgotPasswordRequest request, String clientIp) {
        if (!registerRateLimiter.tryAcquire("forgot:" + clientIp)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many requests. Please try again later");
        }
        userRepository.findByUserMailIgnoreCase(request.userMail().trim())
                .filter(user -> !user.isLocked())
                .ifPresent(user -> {
                    try {
                        otpService.issueAndSend(user, OtpPurpose.RESET_PASSWORD);
                    } catch (ApiException limited) {
                        // Vượt cooldown/hạn mức của riêng email này: vẫn trả 200 để không lộ email có tồn tại
                    }
                });
    }

    @Override
    @Transactional(noRollbackFor = ApiException.class)
    public void resetPassword(ResetPasswordRequest request) {
        // Kiểm tra mật khẩu trước khi động đến OTP để gõ nhầm mật khẩu không tốn lượt thử mã
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Passwords do not match");
        }
        if (request.newPassword().getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_PASSWORD_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password is too long (max 72 bytes)");
        }
        User user = findByMailOrThrow(request.userMail());
        otpService.verify(user, OtpPurpose.RESET_PASSWORD, request.otp(), true);

        user.setPassword(passwordEncoder.encode(request.newPassword()));
        // Đổi mật khẩu => mọi phiên đăng nhập cũ phải hết hiệu lực
        refreshTokenRepository.revokeAllByUserId(user.getUserId(), OffsetDateTime.now());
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
        return toResponse(user, loadRoles(userId), loadStaffGroups(userId), loadPermissions(userId));
    }

    // ---------------------------------------------------------------- helpers

    /** Tạo access + refresh token, lưu hash của refresh token vào identity.refresh_token. */
    private AuthResult issueTokens(User user) {
        Long userId = user.getUserId();
        List<String> roles = loadRoles(userId);
        List<String> staffGroups = loadStaffGroups(userId);
        List<String> authorities = new ArrayList<>(loadPermissions(userId));
        authorities.addAll(loadAllScopeAuthorities(userId));

        String accessToken = jwtService.createAccessToken(userId, roles, staffGroups, authorities);
        JwtService.IssuedToken refresh = jwtService.createRefreshToken(userId);

        RefreshToken entity = new RefreshToken();
        entity.setUser(user);
        entity.setTokenHash(JwtService.sha256Hex(refresh.value()));
        entity.setExpiresAt(OffsetDateTime.ofInstant(refresh.expiresAt(), ZoneOffset.UTC));
        entity.setCreatedAt(OffsetDateTime.now());
        refreshTokenRepository.save(entity);

        // Response của login/refresh không kèm permissions (FE lấy qua /me) => truyền null để ẩn khỏi JSON
        return new AuthResult(toResponse(user, roles, staffGroups, null), accessToken, refresh.value());
    }

    private List<String> loadRoles(Long userId) {
        return userRepository.findRoleNamesByUserId(userId);
    }

    private List<String> loadStaffGroups(Long userId) {
        return staffGroupMemberRepository.findGroupCodesByUserId(userId);
    }

    /** Permission từ role + permission gán trực tiếp + các nhóm Staff, loại trùng và sắp xếp ổn định. */
    private List<String> loadPermissions(Long userId) {
        TreeSet<String> codes = new TreeSet<>(userRepository.findRolePermissionCodesByUserId(userId));
        codes.addAll(userRepository.findDirectPermissionCodesByUserId(userId));
        for (Object[] row : staffGroupMemberRepository.findGroupPermissionScopesByUserId(userId)) {
            codes.add((String) row[0]);
        }
        return new ArrayList<>(codes);
    }

    /**
     * Authority "<CODE>:ALL" cho quyền có phạm vi ALL: từ nhóm có scope ALL, hoặc từ role
     * (quyền cấp qua role không bị giới hạn theo nhóm, vd: ADMIN). Chỉ đưa vào token, /me không trả.
     */
    private List<String> loadAllScopeAuthorities(Long userId) {
        TreeSet<String> codes = new TreeSet<>(staffGroupMemberRepository.findScopedRolePermissionCodesByUserId(userId));
        for (Object[] row : staffGroupMemberRepository.findGroupPermissionScopesByUserId(userId)) {
            if (StaffScope.ALL.equals(row[1])) {
                codes.add((String) row[0]);
            }
        }
        return codes.stream().map(StaffScope::allAuthority).toList();
    }

    private UserResponse toResponse(User user, List<String> roles, List<String> staffGroups, List<String> permissions) {
        return new UserResponse(user.getUserId(), user.getUserName(), user.getUserMail(), roles, staffGroups, permissions);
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

    /** Suy ra email hay username bị trùng từ tên ràng buộc UNIQUE trong thông báo lỗi của PostgreSQL. */
    private ApiException duplicateFrom(DataIntegrityViolationException ex) {
        String detail = String.valueOf(ex.getMostSpecificCause().getMessage()).toLowerCase(Locale.ROOT);
        if (detail.contains("user_name")) {
            return new ApiException(HttpStatus.CONFLICT, "Username already exists");
        }
        if (detail.contains("user_mail")) {
            return new ApiException(HttpStatus.CONFLICT, "Email already exists");
        }
        throw ex; // lỗi toàn vẹn dữ liệu khác: không đoán, để trả 500
    }

    private User findByMailOrThrow(String mail) {
        return userRepository.findByUserMailIgnoreCase(mail.trim())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Account not found"));
    }

    /** purpose không gửi/để trống = REGISTER. Giá trị hợp lệ đã được @Pattern ở DTO kiểm tra. */
    private static OtpPurpose parsePurpose(String purpose) {
        return purpose == null || purpose.isBlank() ? OtpPurpose.REGISTER : OtpPurpose.valueOf(purpose);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private ApiException tooManyAttempts() {
        return new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many failed login attempts. Please try again later");
    }

    /**
     * 403 nếu tài khoản chưa xác thực OTP hoặc bị khoá. Chỉ gọi SAU khi mật khẩu đã đúng,
     * nên người lạ không dò được trạng thái tài khoản của người khác.
     */
    private void assertAccountUsable(User user) {
        if (user.isLocked()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Account locked");
        }
        if (!user.isVerified()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Account not verified");
        }
    }
}
