package com.nexus.backend.order.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Chỉ đọc từ logistics.ghn_dispatch; ticket này không tạo hay đồng bộ vận đơn. */
public record OrderShipmentResponse(
        @JsonProperty("status") String status,
        @JsonProperty("tracking_number") String trackingNumber) {
}
