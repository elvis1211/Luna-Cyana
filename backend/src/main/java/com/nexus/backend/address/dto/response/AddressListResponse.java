package com.nexus.backend.address.dto.response;

import java.util.List;

/** GET /api/v1/user/addresses -> {"data": [...]} (mặc định đứng đầu). */
public record AddressListResponse(List<AddressResponse> data) {
}
