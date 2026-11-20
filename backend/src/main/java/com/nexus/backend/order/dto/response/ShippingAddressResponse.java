package com.nexus.backend.order.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Địa chỉ giao hàng của đơn: chỉ Seller của đơn và chính Buyer đặt đơn nhìn thấy (AC-05). */
public record ShippingAddressResponse(
        @JsonProperty("receiver_name") String receiverName,
        @JsonProperty("receiver_phone") String receiverPhone,
        @JsonProperty("street") String street,
        @JsonProperty("ward") String ward,
        @JsonProperty("district") String district,
        @JsonProperty("province") String province) {
}
