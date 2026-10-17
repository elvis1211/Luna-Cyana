package com.nexus.backend.auth.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Body của POST /api/v1/auth/verify-otp.
 * purpose: REGISTER (mặc định, xác thực email và kích hoạt tài khoản) hoặc RESET_PASSWORD (chỉ kiểm tra mã, chưa dùng hết).
 */
public record VerifyOtpRequest(
        @JsonProperty("user_mail")
        @NotBlank(message = "Invalid input data")
        @Size(max = 255, message = "Invalid input data")
        @Pattern(regexp = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", message = "Enter a valid email address")
        String userMail,

        @JsonProperty("otp")
        @NotBlank(message = "Invalid input data")
        @Pattern(regexp = "^\\d{6}$", message = "OTP must be 6 digits")
        String otp,

        @JsonProperty("purpose")
        @Pattern(regexp = "^(REGISTER|RESET_PASSWORD)$", message = "Invalid purpose")
        String purpose) {
}
