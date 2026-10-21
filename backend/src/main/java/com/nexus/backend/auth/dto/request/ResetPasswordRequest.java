package com.nexus.backend.auth.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Body của POST /api/v1/auth/reset-password. Quy tắc mật khẩu giống lúc đăng ký. */
public record ResetPasswordRequest(
        @JsonProperty("user_mail")
        @NotBlank(message = "Invalid input data")
        @Size(max = 255, message = "Invalid input data")
        @Pattern(regexp = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", message = "Enter a valid email address")
        String userMail,

        @JsonProperty("otp")
        @NotBlank(message = "Invalid input data")
        @Pattern(regexp = "^\\d{6}$", message = "OTP must be 6 digits")
        String otp,

        @JsonProperty("new_password")
        @NotBlank(message = "Invalid input data")
        @Pattern(regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}$",
                message = "Password must be at least 8 characters with upper, lower, number and special character")
        String newPassword,

        @JsonProperty("confirm_password")
        @NotBlank(message = "Invalid input data")
        String confirmPassword) {
}
