package com.nexus.backend.common.security;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.security.access.prepost.PreAuthorize;

/**
 * S-14 (SCRUM-519, D10): tài khoản SELLER không dùng tính năng của người mua (nạp tiền ví, cọc, đặt giá,
 * auto-bid, giỏ hàng, theo dõi) => 403 "Access denied" qua accessDeniedHandler của SecurityConfig.
 * Tài khoản có ADMIN vẫn qua (quyết định BA 10/11: Admin không bị chặn ở API mua hàng); BUYER không bị ảnh hưởng.
 * Staff đã bị chặn riêng ở STAFF_BLOCKED_ENDPOINTS (SCRUM-491).
 * Ngoại lệ (chốt 26/11/2026): Seller nạp ví qua endpoint riêng /api/v1/seller/wallet/topups để trả phí ký gửi, phí gửi trả.
 * Gắn ở class controller hoặc từng method; cần {@code @EnableMethodSecurity} (đã bật trong SecurityConfig).
 */
@Target({ElementType.TYPE, ElementType.METHOD})
@Retention(RetentionPolicy.RUNTIME)
@Documented
@PreAuthorize("!hasRole('SELLER') or hasRole('ADMIN')")
public @interface BlockSeller {
}
