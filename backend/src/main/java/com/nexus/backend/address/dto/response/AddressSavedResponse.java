package com.nexus.backend.address.dto.response;

/** POST/PUT/PATCH default -> {"message": "...", "address": {...}}. */
public record AddressSavedResponse(String message, AddressResponse address) {
}
