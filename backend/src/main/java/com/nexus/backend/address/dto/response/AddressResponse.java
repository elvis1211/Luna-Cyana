package com.nexus.backend.address.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.user.entity.UserAddress;

public record AddressResponse(
        @JsonProperty("address_id") String addressId,
        @JsonProperty("receiver_name") String receiverName,
        @JsonProperty("receiver_phone") String receiverPhone,
        String province,
        String district,
        String ward,
        @JsonProperty("street_detail") String streetDetail,
        @JsonProperty("address_type") String addressType,
        @JsonProperty("is_default") boolean isDefault,
        String status) {

    public static AddressResponse from(UserAddress a) {
        return new AddressResponse(PublicId.format(PublicId.ADDRESS, a.getAddressId()), a.getReceiverName(),
                a.getReceiverPhone(), a.getProvince(), a.getDistrict(), a.getWard(), a.getStreetDetail(),
                a.getAddressType(), Boolean.TRUE.equals(a.getIsDefault()), a.getStatus());
    }
}
