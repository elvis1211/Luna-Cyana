package com.nexus.backend.auth.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Body của POST /api/v1/auth/resend-otp. purpose: chỉ hỗ trợ REGISTER (mặc định); quên mật khẩu gọi lại /forgot-password. */
public record ResendOtpRequest(
        @JsonProperty("user_mail")
        @NotBlank(message = "Invalid input data")
        @Size(max = 255, message = "Invalid input data")
        @Pattern(regexp = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", message = "Enter a valid email address")
        String userMail,

        @JsonProperty("purpose")
        @Pattern(regexp = "^(REGISTER|RESET_PASSWORD)$", message = "Invalid purpose")
        String purpose) {
}
