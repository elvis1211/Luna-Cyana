package com.nexus.backend.user.service;

import com.nexus.backend.auth.repository.ProfileRepository;
import com.nexus.backend.auth.repository.RoleRepository;
import com.nexus.backend.auth.repository.RoleUserRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.role.entity.Role;
import com.nexus.backend.role.entity.RoleUser;
import com.nexus.backend.staffgroup.service.StaffGroupService;
import com.nexus.backend.user.dto.CreateUserRequest;
import com.nexus.backend.user.dto.CreateUserResponse;
import com.nexus.backend.user.entity.Profile;
import com.nexus.backend.user.entity.User;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Tài khoản do Admin tạo (khác với đăng ký công khai ở AuthService). */
@Service
public class UserAccountService {

    /** Role cố định của tài khoản tạo qua API này, client không chọn được. */
    private static final String CREATED_ROLE = "STAFF";

    /** bcrypt chỉ xét 72 byte đầu của mật khẩu. */
    private static final int BCRYPT_MAX_PASSWORD_BYTES = 72;

    /** Cùng quy tắc mật khẩu với RegisterRequest. */
    private static final String STRONG_PASSWORD = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}$";

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RoleUserRepository roleUserRepository;
    private final ProfileRepository profileRepository;
    private final PasswordEncoder passwordEncoder;
    private final StaffGroupService staffGroupService;

    public UserAccountService(UserRepository userRepository, RoleRepository roleRepository,
                              RoleUserRepository roleUserRepository, ProfileRepository profileRepository,
                              PasswordEncoder passwordEncoder, StaffGroupService staffGroupService) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.roleUserRepository = roleUserRepository;
        this.profileRepository = profileRepository;
        this.passwordEncoder = passwordEncoder;
        this.staffGroupService = staffGroupService;
    }

    /**
     * Tạo tài khoản STAFF dùng được ngay, không cần OTP vì do Admin tạo, và ghi các nhóm vào staff_group_member.
     * actorId là Admin đang gọi (lưu vào assigned_by).
     * Lỗi: 400 dữ liệu sai hoặc "Invalid staff group", 409 email/username/số điện thoại đã tồn tại, 422 mật khẩu yếu.
     */
    @Transactional
    public CreateUserResponse createStaff(Long actorId, CreateUserRequest request) {
        List<String> groups = staffGroupService.validateGroupCodes(request.staffGroups());
        if (!request.password().equals(request.confirmPassword())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Passwords do not match");
        }
        if (request.password().getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_PASSWORD_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password is too long (max 72 bytes)");
        }
        if (!request.password().matches(STRONG_PASSWORD)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Password must be at least 8 characters with upper, lower, number and special character");
        }

        // Email lưu dạng chữ thường (login cũng tra cứu theo chữ thường)
        String mail = request.userMail().trim().toLowerCase(Locale.ROOT);
        String userName = request.userName().trim();
        String phone = request.phoneNumber().trim();

        if (userRepository.existsByUserMailIgnoreCase(mail)) {
            throw new ApiException(HttpStatus.CONFLICT, "Email already exists");
        }
        if (userRepository.existsByUserNameIgnoreCase(userName)) {
            throw new ApiException(HttpStatus.CONFLICT, "Username already exists");
        }
        // 0901234567 và +84901234567 là cùng một số. Cột phone_number không có UNIQUE nên chỉ kiểm tra được ở đây.
        if (userRepository.existsByPhoneNumberIn(phoneVariants(phone))) {
            throw new ApiException(HttpStatus.CONFLICT, "Phone number already exists");
        }

        // Thiếu role trong DB là lỗi cấu hình (chưa chạy Flyway V13) => 500, không phải lỗi của client
        Role role = roleRepository.findByRoleName(CREATED_ROLE)
                .orElseThrow(() -> new IllegalStateException(
                        "Role '" + CREATED_ROLE + "' chưa có trong identity.role — hãy kiểm tra Flyway V13"));

        User user = new User();
        user.setUserName(userName);
        user.setUserMail(mail);
        user.setPassword(passwordEncoder.encode(request.password()));
        user.setGender(request.gender());
        user.setPhoneNumber(phone);
        user.setDateOfBirth(request.dateOfBirth());
        user.setRating(BigDecimal.ZERO);
        user.setVerified(true); // Admin tạo nên không cần OTP
        user.setLocked(false);
        try {
            // flush ngay để bắt vi phạm UNIQUE nếu có request khác tạo trùng giữa lúc kiểm tra và lúc ghi
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException ex) {
            throw duplicateFrom(ex);
        }

        Profile profile = new Profile();
        profile.setUser(user);
        profile.setFullName(request.fullName() == null || request.fullName().isBlank() ? null : request.fullName().trim());
        profile.setGender(request.gender());
        profile.setDateOfBirth(request.dateOfBirth());
        profile.setPhoneNumber(phone);
        profileRepository.save(profile);

        RoleUser roleUser = new RoleUser();
        roleUser.getId().setRoleId(role.getRoleId());
        roleUser.getId().setUserId(user.getUserId());
        roleUser.setRole(role);
        roleUser.setUser(user);
        roleUserRepository.save(roleUser);

        // replaceGroups ghi audit STAFF_GROUPS_CHANGED trong cùng transaction
        List<String> savedGroups = staffGroupService.replaceGroups(user.getUserId(), groups, actorId);

        return new CreateUserResponse(true, new CreateUserResponse.Data(
                user.getUserId(), user.getUserName(), user.getUserMail(), user.getPhoneNumber(), user.getGender(),
                null, user.getDateOfBirth(), user.getRating(), List.of(CREATED_ROLE), savedGroups));
    }

    private static List<String> phoneVariants(String phone) {
        return phone.startsWith("+84")
                ? List.of(phone, "0" + phone.substring(3))
                : List.of(phone, "+84" + phone.substring(1));
    }

    /** Suy ra email hay username bị trùng từ tên ràng buộc UNIQUE trong thông báo lỗi của PostgreSQL. */
    private static ApiException duplicateFrom(DataIntegrityViolationException ex) {
        String detail = String.valueOf(ex.getMostSpecificCause().getMessage()).toLowerCase(Locale.ROOT);
        if (detail.contains("user_name")) {
            return new ApiException(HttpStatus.CONFLICT, "Username already exists");
        }
        if (detail.contains("user_mail")) {
            return new ApiException(HttpStatus.CONFLICT, "Email already exists");
        }
        throw ex; // lỗi toàn vẹn dữ liệu khác: không đoán, để trả 500
    }
}
