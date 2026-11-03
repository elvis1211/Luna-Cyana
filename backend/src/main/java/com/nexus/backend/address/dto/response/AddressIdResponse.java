package com.nexus.backend.address.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** DELETE -> {"message": "...", "address_id": "ADDR-001"}. */
public record AddressIdResponse(String message, @JsonProperty("address_id") String addressId) {
}
