package com.nexus.backend.auth.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * Body của POST /api/v1/auth/register — tên field JSON theo API_LIST_FULL.md (snake_case).
 *
 * Quy tắc validate giữ khớp với RegisterPage.tsx (EMAIL_RE, PHONE_RE, PASSWORD_RE).
 * - full_name: FE có gửi dù API_LIST chưa liệt kê -> nhận như field tuỳ chọn, lưu vào identity.profile.
 * - role: BUYER hoặc SELLER do người dùng chọn trên UI, có hiệu lực ngay (không cần admin duyệt).
 *   Không gửi hoặc để trống thì mặc định BUYER. Các giá trị khác (vd: ADMIN) bị từ chối với 400.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record RegisterRequest(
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
        @Pattern(regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}$",
                message = "Password must be at least 8 characters with upper, lower, number and special character")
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

        @JsonProperty("role")
        @Pattern(regexp = "^(BUYER|SELLER)$", message = "Role must be BUYER or SELLER")
        String role) {
}
