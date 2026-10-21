package com.nexus.backend.user.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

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
        BigDecimal rating,
        @JsonProperty("review_count") Integer reviewCount,
        Address address) {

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
