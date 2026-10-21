package com.nexus.backend.inventory.dto.response;

import java.util.List;

/** Body của GET /product/my_products: { page, size, total, items }. page bắt đầu từ 1. */
public record MyProductsResponse(int page, int size, long total, List<MyProductResponse> items) {
}
