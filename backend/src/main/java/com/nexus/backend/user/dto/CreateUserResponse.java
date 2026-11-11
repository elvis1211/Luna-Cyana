package com.nexus.backend.user.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Response của POST /api/v1/user/create, tên field theo API_LIST_FULL.md (camelCase, bọc success/data). */
public record CreateUserResponse(boolean success, Data data) {

    /** address luôn null khi mới tạo: API này không nhận địa chỉ. */
    public record Data(
            Long userId,
            String userName,
            String userMail,
            String phoneNumber,
            String gender,
            String address,
            LocalDate dateOfBirth,
            BigDecimal rating,
            List<String> roles,
            @JsonProperty("staff_groups") List<String> staffGroups) {
    }
}
