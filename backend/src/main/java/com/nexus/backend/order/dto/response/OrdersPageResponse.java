package com.nexus.backend.order.dto.response;

import java.util.List;

/** Body của GET /orders và GET /seller/orders: { page, size, total, items }. page bắt đầu từ 1. */
public record OrdersPageResponse(int page, int size, long total, List<OrderResponse> items) {
}
