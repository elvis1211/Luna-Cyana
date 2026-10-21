package com.nexus.backend.auth.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body của POST /api/v1/auth/login — tên field JSON theo API_LIST_FULL.md (snake_case). */
public record LoginRequest(
        @JsonProperty("user_mail")
        @NotBlank(message = "Missing required fields")
        @Size(max = 255, message = "Invalid input data")
        String userMail,

        @JsonProperty("password")
        @NotBlank(message = "Missing required fields")
        @Size(max = 255, message = "Invalid input data")
        String password) {
}
