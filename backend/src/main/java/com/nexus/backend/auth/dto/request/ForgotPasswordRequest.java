package com.nexus.backend.auth.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Body của POST /api/v1/auth/forgot-password. */
public record ForgotPasswordRequest(
        @JsonProperty("user_mail")
        @NotBlank(message = "Invalid email")
        @Size(max = 255, message = "Invalid email")
        @Pattern(regexp = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", message = "Invalid email")
        String userMail) {
}
