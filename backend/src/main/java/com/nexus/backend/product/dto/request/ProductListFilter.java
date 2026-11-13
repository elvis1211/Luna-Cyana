package com.nexus.backend.product.dto.request;

import java.math.BigDecimal;

public record ProductListFilter(String keyword, String categoryId, String status, BigDecimal minPrice,
                                BigDecimal maxPrice, String sortBy, String order, Integer page, Integer size) {
}
