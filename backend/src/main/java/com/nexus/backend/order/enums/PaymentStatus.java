package com.nexus.backend.order.enums;

/** Trạng thái thanh toán của đơn (commerce.orders.payment_status), tách riêng với trạng thái đơn (đặc tả mục 24). */
public enum PaymentStatus {
    UNPAID, PENDING, PAID, HELD, REFUNDED;

    /** Null/rỗng = không lọc; giá trị lạ = null để service trả 400. */
    public static PaymentStatus parse(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return valueOf(value.trim().toUpperCase(java.util.Locale.ROOT));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
