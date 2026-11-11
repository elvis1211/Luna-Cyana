package com.nexus.backend.auction.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * Payload hủy auction: { "reason": "...", "evidence": ["https://..."] }.
 * reason bắt buộc (1–500 ký tự), evidence tuỳ chọn (tối đa 10 URL http/https). Kiểm tra ở service để trả 400.
 */
public record CancelAuctionRequest(
        @JsonProperty("reason")
        String reason,
        @JsonProperty("evidence")
        List<String> evidence
) {
}
