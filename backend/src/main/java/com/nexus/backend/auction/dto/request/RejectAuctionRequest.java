package com.nexus.backend.auction.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Staff từ chối phiên đấu giá: bắt buộc có lý do để seller biết cần sửa gì. */
public record RejectAuctionRequest(
        @JsonProperty("reason")
        @NotBlank(message = "Reject reason is required")
        @Size(max = 500, message = "Reject reason is too long (max 500 characters)")
        String reason) {
}
