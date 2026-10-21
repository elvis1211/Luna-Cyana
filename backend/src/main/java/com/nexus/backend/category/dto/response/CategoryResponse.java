package com.nexus.backend.category.dto.response;

/** Một danh mục (khớp Category trong frontend/src/types/liveAuction.ts — key camelCase theo API_LIST_FULL.md). */
public record CategoryResponse(
        String categoryId,
        String categoryName,
        String description,
        String status) {
}
