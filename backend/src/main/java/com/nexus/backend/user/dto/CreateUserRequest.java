package com.nexus.backend.user.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

/**
 * Body của POST /api/v1/user/create — quy tắc validate giữ khớp với RegisterRequest.
 * - Không có field role: role do server quyết định (STAFF), client gửi kèm role cũng bị bỏ qua.
 * - Độ mạnh mật khẩu kiểm tra ở service để trả 422 theo API_LIST_FULL.md (không phải 400 như @Valid).
 * - staff_groups bắt buộc (ít nhất 1 mã trong identity.staff_group); thiếu/sai mã kiểm tra ở service => 400 "Invalid staff group".
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record CreateUserRequest(
        @JsonProperty("full_name")
        @Size(max = 150, message = "Full name must not exceed 150 characters")
        String fullName,

        @JsonProperty("user_name")
        @NotBlank(message = "Invalid input data")
        @Pattern(regexp = "^\\S{3,100}$", message = "Username must be 3-100 characters with no spaces")
        String userName,

        @JsonProperty("user_mail")
        @NotBlank(message = "Invalid input data")
        @Size(max = 255, message = "Invalid input data")
        @Pattern(regexp = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", message = "Enter a valid email address")
        String userMail,

        @JsonProperty("password")
        @NotBlank(message = "Invalid input data")
        String password,

        @JsonProperty("confirm_password")
        @NotBlank(message = "Invalid input data")
        String confirmPassword,

        @JsonProperty("phone_number")
        @NotBlank(message = "Invalid input data")
        @Pattern(regexp = "^(0|\\+84)\\d{9}$", message = "Enter a valid phone number (e.g. 0901234567)")
        String phoneNumber,

        @JsonProperty("gender")
        @NotBlank(message = "Invalid input data")
        @Pattern(regexp = "^(MALE|FEMALE|OTHER)$", message = "Gender must be MALE, FEMALE or OTHER")
        String gender,

        @JsonProperty("date_of_birth")
        @NotNull(message = "Invalid input data")
        @Past(message = "Birth date must be in the past")
        LocalDate dateOfBirth,

        @JsonProperty("staff_groups")
        List<String> staffGroups) {
}
