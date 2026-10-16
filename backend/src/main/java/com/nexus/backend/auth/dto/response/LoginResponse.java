package com.nexus.backend.auth.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Body của POST /login: {"user": {...}}. Token nằm ở cookie, KHÔNG nằm trong body. */
public record LoginResponse(@JsonProperty("user") UserResponse user) {
}
