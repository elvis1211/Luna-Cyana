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
        @JsonProperty("date_of_birth") @Past(message = "Date of birth must be in the past") LocalDate dateOfBirth) {}
