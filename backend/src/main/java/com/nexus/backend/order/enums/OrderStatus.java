package com.nexus.backend.order.enums;

import java.util.Locale;

/**
 * Trạng thái đơn (commerce.orders.order_status). Gồm các giá trị theo đặc tả (sprint 6 sẽ dùng) và các giá trị
 * hiện CheckoutService còn ghi (PAID, PAYMENT_PENDING, FAILED...). Giữ nguyên để không làm hỏng luồng thanh toán đang chạy;
 * trạng thái thanh toán luôn đọc từ payment_status, không suy từ cột này.
 */
public enum OrderStatus {
    PENDING_CONFIRMATION, CONFIRMED, PREPARING, SHIPPED, DELIVERED, COMPLETED, CANCELLED,
    // Đơn Mua trên sàn v0.8 (mục 10.2): giao thất bại / Buyer từ chối COD rồi hàng về Seller
    RETURNING, RETURNED, RETURN_REQUESTED,
    // Giá trị cũ của luồng checkout hiện tại
    PENDING, PAYMENT_PENDING, PAID, FAILED, EXPIRED, PROCESSING, SHIPPING;

    /** Null/rỗng = không lọc; giá trị lạ = null để service trả 400. */
    public static OrderStatus parse(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
