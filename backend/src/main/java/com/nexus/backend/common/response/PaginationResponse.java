package com.nexus.backend.common.response;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Khối "pagination" dùng chung (khớp type Pagination trong frontend/src/types/common.ts). */
public record PaginationResponse(
        @JsonProperty("page") int page,
        @JsonProperty("size") int size,
        @JsonProperty("total_items") long totalItems,
        @JsonProperty("total_pages") int totalPages) {

    public static PaginationResponse of(int page, int size, long totalItems) {
        int totalPages = Math.max(1, (int) Math.ceil(totalItems / (double) size));
        return new PaginationResponse(page, size, totalItems, totalPages);
    }
}
