package com.nexus.backend.order.controller;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.common.security.BlockSeller;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.service.DirectCartService;
import com.nexus.backend.order.service.DirectOrderService;
import com.nexus.backend.payment.service.VnpayGateway;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Signed browser return is a second delivery channel; it uses exactly the same idempotent settlement as IPN. */
@BlockSeller
@RestController
public class DirectVnpayReturnController {
    private final JdbcTemplate jdbc;
    private final VnpayGateway gateway;
    private final DirectOrderService orders;
    private final DirectCartService carts;

    public DirectVnpayReturnController(JdbcTemplate jdbc, VnpayGateway gateway, DirectOrderService orders, DirectCartService carts) {
        this.jdbc = jdbc; this.gateway = gateway; this.orders = orders; this.carts = carts;
    }

    @PostMapping("/api/v1/orders/vnpay/return")
    public Map<String, Object> verify(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody Map<String, String> fields) {
        if (fields.size() > 40 || fields.values().stream().anyMatch(v -> v == null || v.length() > 4096)
                || !gateway.verify(fields)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Không xác minh được chữ ký kết quả VNPay");
        }
        String reference = fields.getOrDefault("vnp_TxnRef", "");
        boolean grouped = reference.startsWith("DG");
        if (!grouped && !reference.startsWith("DS")) throw new ApiException(HttpStatus.BAD_REQUEST, "Mã giao dịch không thuộc đơn mua trên sàn");
        String query = grouped ? """
                select o.order_id, o.order_status, o.payment_status from commerce.orders o
                join commerce.group_payment_attempt a on a.group_id=o.checkout_group_id
                where a.reference=? and a.user_id=? and o.user_id=? order by o.order_id
                """ : """
                select o.order_id, o.order_status, o.payment_status from commerce.orders o
                join commerce.direct_payment_attempt a on a.order_id=o.order_id
                where a.reference=? and a.user_id=? and o.user_id=? order by o.order_id
                """;
        var before = jdbc.queryForList(query, reference, user.userId(), user.userId());
        if (before.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy giao dịch của bạn");
        Map<String, String> result = grouped ? carts.ipn(fields) : orders.ipn(fields);
        if (!List.of("00", "02", "99").contains(result.get("RspCode"))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Kết quả VNPay không khớp giao dịch");
        }
        var rows = jdbc.queryForList(query, reference, user.userId(), user.userId());
        boolean refunded = rows.stream().allMatch(o -> "REFUNDED".equals(o.get("payment_status")));
        boolean paid = rows.stream().allMatch(o -> List.of("PAID", "REFUNDED").contains(o.get("payment_status")));
        boolean failed = rows.stream().allMatch(o -> List.of("CANCELLED", "FAILED", "EXPIRED").contains(o.get("order_status")));
        String attemptState = jdbc.queryForObject(grouped
                ? "select state from commerce.group_payment_attempt where reference=? and user_id=?"
                : "select state from commerce.direct_payment_attempt where reference=? and user_id=?", String.class, reference, user.userId());
        failed = failed || "FAILED".equals(attemptState);
        String state = refunded ? "REFUNDED" : paid ? "PAID" : failed ? "FAILED" : "PENDING";
        return Map.of("payment_status", state, "order_ids", rows.stream()
                .map(o -> PublicId.format("ORD", ((Number) o.get("order_id")).longValue())).toList());
    }
}
