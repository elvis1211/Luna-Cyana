package com.nexus.backend.order.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.OffsetDateTime;

/**
 * Kết quả đặt mua / thanh toán lại. payment_url và hold_expires_at chỉ có với VNPAY (null với COD).
 * hold_expires_at = hạn giữ hàng gốc, không đổi khi thanh toán lại (RES-04).
 */
public record DirectOrderPlacedResponse(
        @JsonProperty("order") OrderResponse order,
        @JsonProperty("payment_url") String paymentUrl,
        @JsonProperty("hold_expires_at") OffsetDateTime holdExpiresAt) {
}
