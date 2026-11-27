package com.nexus.backend.user.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record ProfileResponse(
        @JsonProperty("user_id") Long userId,
        @JsonProperty("user_name") String userName,
        @JsonProperty("full_name") String fullName,
        @JsonProperty("user_mail") String userMail,
        @JsonProperty("email_verified") boolean emailVerified,
        @JsonProperty("phone_number") String phoneNumber,
        String gender,
        @JsonProperty("date_of_birth") LocalDate dateOfBirth,
        @JsonProperty("avatar_url") String avatarUrl,
        List<String> roles,
        /** Điểm đánh giá sao (0-5) từ giao dịch, không phải điểm uy tín */
        BigDecimal rating,
        @JsonProperty("review_count") Integer reviewCount,
        Address address,
        /** Điểm uy tín theo vai trò (BR-REP-01, bắt đầu 100): {"BUYER": 100, "SELLER": 95} — chỉ các vai trò tài khoản có */
        Map<String, BigDecimal> reputation) {

    @io.swagger.v3.oas.annotations.media.Schema(name = "ProfileAddress")
    public record Address(
            @JsonProperty("address_id") Long addressId,
            @JsonProperty("receiver_name") String receiverName,
            @JsonProperty("receiver_phone") String receiverPhone,
            @JsonProperty("province") String province,
            @JsonProperty("district") String district,
            @JsonProperty("ward") String ward,
            @JsonProperty("street_detail") String streetDetail,
            @JsonProperty("address_type") String addressType,
            @JsonProperty("is_default") Boolean isDefault) {}
}
