package com.nexus.backend.user.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record UpdateProfileRequest(
        @JsonProperty("full_name") @NotBlank @Size(max = 150) String fullName,
        @JsonProperty("phone_number") @NotBlank @Size(max = 20) String phoneNumber,
        @Pattern(regexp = "MALE|FEMALE|OTHER", message = "Gender must be MALE, FEMALE or OTHER") String gender,
        @JsonProperty("date_of_birth") @Past(message = "Date of birth must be in the past") LocalDate dateOfBirth,
        @JsonProperty("receiver_name") @Size(max = 150) String receiverName,
        @JsonProperty("receiver_phone") @Size(max = 20) String receiverPhone,
        @Size(max = 100) String province,
        @Size(max = 100) String district,
        @Size(max = 100) String ward,
        @JsonProperty("street_detail") @Size(max = 255) String streetDetail,
        @JsonProperty("address_type") @Size(max = 30) String addressType,
        @JsonProperty("is_default") Boolean isDefault) {}
