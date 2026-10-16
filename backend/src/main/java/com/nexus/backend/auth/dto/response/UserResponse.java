package com.nexus.backend.auth.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * Thông tin user trả cho FE (khớp type User trong frontend/src/types/auth.ts).
 * /login không trả permissions (null => bị ẩn khỏi JSON), /me thì có.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record UserResponse(
        @JsonProperty("user_id") Long userId,
        @JsonProperty("user_name") String userName,
        @JsonProperty("user_mail") String userMail,
        @JsonProperty("roles") List<String> roles,
        @JsonProperty("permissions") List<String> permissions) {
}
