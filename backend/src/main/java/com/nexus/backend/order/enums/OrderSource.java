package com.nexus.backend.order.enums;

/** Nguồn của đơn (commerce.orders.source_type). */
public enum OrderSource {
    /** Phiên đấu giá chốt theo giờ, người thắng thanh toán. */
    AUCTION,
    /** Phiên đấu giá chốt bằng Mua ngay (S-25). */
    BUY_NOW,
    /** Bán thẳng không qua phiên (chưa có luồng tạo đơn; để sẵn cho sprint sau). */
    DIRECT_SALE
}
