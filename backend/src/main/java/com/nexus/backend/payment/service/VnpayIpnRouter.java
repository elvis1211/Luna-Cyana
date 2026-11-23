package com.nexus.backend.payment.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.order.service.DirectCartService;
import com.nexus.backend.order.service.DirectOrderService;
import com.nexus.backend.wallet.service.WalletTopupService;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/**
 * Định tuyến VNPAY IPN theo tiền tố mã giao dịch và ghi nhật ký ops.webhook_event cho trang Admin "Webhook":
 * 'DS' đơn Mua trên sàn, 'DG' nhóm thanh toán giỏ, 'T' nạp ví, còn lại checkout lô đấu giá.
 * Nhật ký ghi ngoài transaction xử lý nên lần xử lý lỗi (rollback) vẫn được lưu để Admin phát lại.
 */
@Slf4j
@Component
public class VnpayIpnRouter {

    public static final String ENDPOINT = "/api/v1/payments/vnpay/ipn";

    private final CheckoutService checkouts;
    private final WalletTopupService topups;
    private final DirectOrderService directOrders;
    private final VnpayGateway vnpay;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    @Autowired(required = false)
    private DirectCartService directCart;

    public VnpayIpnRouter(CheckoutService checkouts, WalletTopupService topups, DirectOrderService directOrders, VnpayGateway vnpay,
                          JdbcTemplate jdbc, ObjectMapper json) {
        this.checkouts = checkouts;
        this.topups = topups;
        this.directOrders = directOrders;
        this.vnpay = vnpay;
        this.jdbc = jdbc;
        this.json = json;
    }

    /** Một IPN từ VNPAY: xử lý rồi ghi nhật ký */
    public Map<String, String> handle(Map<String, String> fields, String sourceIp) {
        Outcome outcome = route(fields);
        try {
            jdbc.update("""
                    insert into ops.webhook_event (source, event_type, reference, http_method, endpoint, source_ip, signature_valid, payload,
                                                   result, response_code, result_note)
                    values ('VNPAY', ?, ?, 'GET', ?, ?, ?, ?::jsonb, ?, ?, ?)""",
                    eventType(fields), fields.getOrDefault("vnp_TxnRef", ""), ENDPOINT, sourceIp, signatureValid(fields),
                    json.writeValueAsString(fields), result(outcome.response().get("RspCode")), outcome.response().get("RspCode"),
                    outcome.note());
        } catch (RuntimeException e) {
            log.warn("Could not log VNPay IPN {}", fields.get("vnp_TxnRef"), e);
        }
        return outcome.response();
    }

    /** Phát lại một IPN FAILED (lỗi phía hệ thống) với đúng payload đã nhận; REJECTED / SUCCESS / DUPLICATE không phát lại */
    public Map<String, Object> replay(long eventId) {
        List<Map<String, Object>> rows = jdbc.queryForList("select * from ops.webhook_event where event_id = ?", eventId);
        if (rows.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Webhook event not found");
        }
        Map<String, Object> e = rows.get(0);
        if (!"FAILED".equals(e.get("result"))) {
            throw new ApiException(HttpStatus.CONFLICT, "Only FAILED events can be replayed (current: " + e.get("result") + ")");
        }
        @SuppressWarnings("unchecked")
        Map<String, String> fields = json.readValue(e.get("payload").toString(), Map.class);
        Outcome outcome = route(fields);
        jdbc.update("""
                update ops.webhook_event set result = ?, response_code = ?, result_note = ?, attempts = attempts + 1, last_attempt_at = now()
                where event_id = ?""", result(outcome.response().get("RspCode")), outcome.response().get("RspCode"), outcome.note(), eventId);
        return Map.of("event_id", eventId, "result", result(outcome.response().get("RspCode")), "response", outcome.response());
    }

    private record Outcome(Map<String, String> response, String note) {
    }

    private Outcome route(Map<String, String> fields) {
        try {
            String ref = fields.getOrDefault("vnp_TxnRef", "");
            Map<String, String> response;
            if (ref.startsWith(DirectOrderService.REFERENCE_PREFIX)) {
                response = directOrders.ipn(fields);
            } else if (ref.startsWith(DirectCartService.GROUP_PREFIX) && directCart != null) {
                response = directCart.ipn(fields);
            } else if (ref.startsWith("T")) {
                response = topups.ipn(fields);
            } else {
                response = checkouts.ipn(fields);
            }
            return new Outcome(response, response.get("Message"));
        } catch (Exception e) {
            log.warn("VNPay IPN {} failed", fields.get("vnp_TxnRef"), e);
            return new Outcome(Map.of("RspCode", "99", "Message", "Unable to confirm. Please retry"),
                    e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }

    private boolean signatureValid(Map<String, String> fields) {
        try {
            return vnpay.verify(fields);
        } catch (RuntimeException e) {
            return false;
        }
    }

    private static String eventType(Map<String, String> fields) {
        boolean ok = "00".equals(fields.get("vnp_ResponseCode")) && "00".equals(fields.get("vnp_TransactionStatus"));
        return ok ? "IPN_PAYMENT_SUCCESS" : "IPN_PAYMENT_FAILED";
    }

    /** RspCode VNPAY → kết quả nhật ký: 00 xử lý xong, 02 đã ghi nhận trước đó, 97/04/01 sai chữ ký/số tiền/mã, còn lại lỗi phát lại được */
    static String result(String code) {
        if (code == null) {
            return "FAILED";
        }
        return switch (code) {
            case "00" -> "SUCCESS";
            case "02" -> "DUPLICATE";
            case "97", "04", "01" -> "REJECTED";
            default -> "FAILED";
        };
    }
}
