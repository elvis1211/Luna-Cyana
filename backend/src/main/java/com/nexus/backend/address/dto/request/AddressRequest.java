package com.nexus.backend.address.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Body của POST/PUT /api/v1/user/addresses. is_default chỉ có nghĩa khi = true (bỏ mặc định bằng cách đặt địa chỉ khác làm mặc định). */
public record AddressRequest(
        @JsonProperty("receiver_name")
        @NotBlank(message = "Receiver name is required")
        @Size(max = 150, message = "Receiver name must be at most 150 characters") String receiverName,
        @JsonProperty("receiver_phone")
        @NotBlank(message = "Receiver phone is required")
        @Pattern(regexp = "^[+\\d][\\d\\s().-]{7,19}$", message = "Receiver phone is invalid") String receiverPhone,
        @NotBlank(message = "Province is required")
        @Size(max = 100, message = "Province must be at most 100 characters") String province,
        @NotBlank(message = "District is required")
        @Size(max = 100, message = "District must be at most 100 characters") String district,
        @NotBlank(message = "Ward is required")
        @Size(max = 100, message = "Ward must be at most 100 characters") String ward,
        @JsonProperty("street_detail")
        @NotBlank(message = "Street detail is required")
        @Size(max = 255, message = "Street detail must be at most 255 characters") String streetDetail,
        @JsonProperty("address_type")
        @Size(max = 30, message = "Address type must be at most 30 characters") String addressType,
        @JsonProperty("is_default") Boolean isDefault) {
}
