package com.nexus.backend.user;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.auth.dto.request.RegisterRequest;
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
import com.nexus.backend.user.entity.User;
import com.nexus.backend.user.service.UserAccountService;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class UserAccountServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private RoleUserRepository roleUserRepository;
    @Mock private ProfileRepository profileRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private StaffGroupService staffGroupService;

    @InjectMocks
    private UserAccountService service;

    private static CreateUserRequest request(String password, String confirm, String phone) {
        return new CreateUserRequest("Staff One", "staff01", "Staff01@Gmail.com", password, confirm, phone,
                "MALE", LocalDate.of(2000, 1, 1), List.of("REVIEW"));
    }

    private static CreateUserRequest validRequest() {
        return request("Abc@1234", "Abc@1234", "0901234567");
    }

    @BeforeEach
    void setUp() {
        Role staff = new Role();
        staff.setRoleId(4L);
        staff.setRoleName("STAFF");
        lenient().when(roleRepository.findByRoleName("STAFF")).thenReturn(Optional.of(staff));
        lenient().when(passwordEncoder.encode(anyString())).thenReturn("hashed");
        lenient().doAnswer(invocation -> {
            invocation.<User>getArgument(0).setUserId(7L);
            return invocation.getArgument(0);
        }).when(userRepository).saveAndFlush(any(User.class));
        lenient().when(staffGroupService.validateGroupCodes(List.of("REVIEW"))).thenReturn(List.of("REVIEW"));
        lenient().when(staffGroupService.replaceGroups(anyLong(), anyCollection(), any())).thenReturn(List.of("REVIEW"));
    }

    @Test
    @DisplayName("Tạo tài khoản: role STAFF, đã verify, mật khẩu băm, email chữ thường")
    void createsVerifiedStaff() {
        CreateUserResponse response = service.createStaff(1L, validRequest());

        ArgumentCaptor<User> user = ArgumentCaptor.forClass(User.class);
        verify(userRepository).saveAndFlush(user.capture());
        assertTrue(user.getValue().isVerified());
        assertFalse(user.getValue().isLocked());
        assertEquals("hashed", user.getValue().getPassword());
        assertEquals("staff01@gmail.com", user.getValue().getUserMail());

        ArgumentCaptor<RoleUser> roleUser = ArgumentCaptor.forClass(RoleUser.class);
        verify(roleUserRepository).save(roleUser.capture());
        assertEquals("STAFF", roleUser.getValue().getRole().getRoleName());

        assertTrue(response.success());
        assertEquals(7L, response.data().userId());
        assertEquals(List.of("STAFF"), response.data().roles());
        assertEquals(List.of("REVIEW"), response.data().staffGroups());
        verify(staffGroupService).replaceGroups(eq(7L), eq(List.of("REVIEW")), eq(1L));
    }

    @Test
    @DisplayName("Nhóm thiếu hoặc sai mã: 400 Invalid staff group, không tạo tài khoản")
    void invalidStaffGroup() {
        when(staffGroupService.validateGroupCodes(List.of("REVIEW")))
                .thenThrow(new ApiException(HttpStatus.BAD_REQUEST, StaffGroupService.INVALID_STAFF_GROUP));
        ApiException ex = assertThrows(ApiException.class, () -> service.createStaff(1L, validRequest()));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertEquals("Invalid staff group", ex.getMessage());
        verify(userRepository, never()).saveAndFlush(any(User.class));
    }

    @Test
    @DisplayName("Xác nhận mật khẩu không khớp: 400")
    void passwordMismatch() {
        ApiException ex = assertThrows(ApiException.class,
                () -> service.createStaff(1L, request("Abc@1234", "Abc@12345", "0901234567")));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @ParameterizedTest
    @ValueSource(strings = {"Ab1!", "alllowercase1!", "ALLUPPER1!", "NoDigits!!", "NoSpecial123"})
    @DisplayName("Mật khẩu yếu: 422")
    void weakPassword(String password) {
        ApiException ex = assertThrows(ApiException.class,
                () -> service.createStaff(1L, request(password, password, "0901234567")));
        assertEquals(HttpStatus.UNPROCESSABLE_CONTENT, ex.getStatus());
    }

    @Test
    @DisplayName("Trùng email: 409")
    void duplicateMail() {
        when(userRepository.existsByUserMailIgnoreCase("staff01@gmail.com")).thenReturn(true);
        ApiException ex = assertThrows(ApiException.class, () -> service.createStaff(1L, validRequest()));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("Email already exists", ex.getMessage());
    }

    @Test
    @DisplayName("Trùng username: 409")
    void duplicateUserName() {
        when(userRepository.existsByUserNameIgnoreCase("staff01")).thenReturn(true);
        ApiException ex = assertThrows(ApiException.class, () -> service.createStaff(1L, validRequest()));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
    }

    @Test
    @DisplayName("Trùng số điện thoại: so cả dạng 0... và +84...")
    void duplicatePhoneChecksBothForms() {
        when(userRepository.existsByPhoneNumberIn(List.of("+84901234567", "0901234567"))).thenReturn(true);
        ApiException ex = assertThrows(ApiException.class,
                () -> service.createStaff(1L, request("Abc@1234", "Abc@1234", "+84901234567")));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("Phone number already exists", ex.getMessage());
    }

    @ParameterizedTest
    @ValueSource(strings = {"STAFF", "ADMIN"})
    @DisplayName("Đăng ký công khai vẫn từ chối STAFF và ADMIN")
    void publicRegistrationRejectsPrivilegedRoles(String role) {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        RegisterRequest register = new RegisterRequest("Name", "user01", "user01@gmail.com", "Abc@1234", "Abc@1234",
                "0901234567", "MALE", LocalDate.of(2000, 1, 1), role);
        assertTrue(validator.validate(register).stream()
                .anyMatch(v -> v.getPropertyPath().toString().equals("role")));
    }
}
