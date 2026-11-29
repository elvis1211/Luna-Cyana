package com.nexus.backend.staffops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.staffops.finance.StaffFinanceService;
import java.util.UUID;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** FIN-01: tạm giữ / bỏ giữ khoản giải ngân chỉ do người giữ task PAYOUT_APPROVAL làm; khoản giữ tay có đường khôi phục. */
@SpringBootTest
@Transactional
class FinanceHoldOwnershipIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired StaffFinanceService finance;

    long a;
    long b;
    long payout;
    long seller;
    long order;

    private long user() {
        String name = "zq-fh-" + UUID.randomUUID().toString().substring(0, 12);
        return jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
    }

    @BeforeEach
    void seed() {
        seller = user();
        long buyer = user();
        a = user();
        b = user();
        long address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, status)
                values (?, 'QA', '0912345678', 'HCM', 'Q1', 'BN', '1 LL', 'HOME', 'ACTIVE') returning address_id""", Long.class, buyer);
        order = jdbc.queryForObject("""
                insert into commerce.orders (user_id, address_id, order_status, shipping_fee, tax, subtotal_amount, total_amount, source_type, seller_id, platform_fee)
                values (?, ?, 'COMPLETED', 30000, 0, 130000, 160000, 'DIRECT_SALE', ?, 10800) returning order_id""", Long.class, buyer, address, seller);
        payout = jdbc.queryForObject("""
                insert into commerce.payout (order_id, seller_id, source, product_name, gross_amount, commission_rate, platform_fee, net_amount,
                    payment_method, delivered_at, eligible_at, status)
                values (?, ?, 'DIRECT_SALE', 'QA', 130000, 0.06, 10800, 119200, 'WALLET', now() - interval '8 days', now() - interval '1 day', 'ELIGIBLE')
                returning payout_id""", Long.class, order, seller);
        // Staff A đang giữ task duyệt giải ngân của khoản này
        jdbc.update("""
                insert into ops.staff_task (task_type, queue, ref_type, ref_id, status, assignee_id, claimed_at, lease_expires_at)
                values ('PAYOUT_APPROVAL', 'FINANCE', 'PAYOUT', ?, 'IN_PROGRESS', ?, now(), now() + interval '1 hour')""", payout, a);
    }

    private String status() {
        return jdbc.queryForObject("select status from commerce.payout where payout_id = ?", String.class, payout);
    }

    @Test
    @DisplayName("Đồng nghiệp không giữ task không tạm giữ / bỏ giữ được; người giữ task tạm giữ rồi bỏ giữ, khoản về ELIGIBLE")
    void onlyTheTaskHolderCanHoldAndUnhold() {
        String id = "PAY-" + payout;
        ApiException colleague = assertThrows(ApiException.class, () -> finance.hold(b, id, "Đồng nghiệp thử giữ"));
        assertEquals(HttpStatus.CONFLICT, colleague.getStatus());
        assertEquals("ELIGIBLE", status(), "khoản không đổi khi bị chặn");

        finance.hold(a, id, "Cần xác minh chứng từ");
        assertEquals("ON_HOLD", status());
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> finance.unhold(b, id, "thử bỏ giữ")).getStatus());

        finance.unhold(a, id, "Đã xác minh xong");
        assertEquals("ELIGIBLE", status());
        assertEquals("IN_PROGRESS", jdbc.queryForObject(
                "select status from ops.staff_task where task_type = 'PAYOUT_APPROVAL' and ref_id = ?", String.class, payout), "A vẫn giữ task để giải ngân");
    }

    @Test
    void payoutDetailsExposeSellerChargeInCalculation() {
        jdbc.update("update commerce.payout set seller_charges=20900, net_amount=net_amount-20900 where payout_id=?", payout);
        Map<String, Object> detail = finance.payout(a, "PAY-"+payout);
        assertEquals(new java.math.BigDecimal("20900.00"), detail.get("seller_charges"));
        @SuppressWarnings("unchecked")
        var fees = (List<Map<String, Object>>)detail.get("fees");
        java.math.BigDecimal deductions = fees.stream().map(x -> (java.math.BigDecimal)x.get("amount")).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        assertEquals(0, ((java.math.BigDecimal)detail.get("gross_amount")).subtract(deductions).compareTo((java.math.BigDecimal)detail.get("net_amount")));
    }

    private java.math.BigDecimal sellerBalance() {
        return jdbc.queryForObject("select coalesce((select balance from commerce.wallet where user_id = ?), 0)", java.math.BigDecimal.class, seller);
    }

    @Test
    @DisplayName("FIN-NEW-01: COD chưa đối soát thì tạm giữ rồi bỏ giữ không mở khoá tiền, giải ngân bị chặn; đối soát xong mới giải ngân một lần")
    void unreconciledCodPayoutIsNotReleasedThroughHoldAndUnhold() {
        String id = "PAY-" + payout;
        jdbc.update("update commerce.payout set payment_method = 'COD', status = 'NOT_ELIGIBLE' where payout_id = ?", payout);
        java.math.BigDecimal before = sellerBalance();

        finance.hold(a, id, "Kiểm tra đơn COD");
        finance.unhold(a, id, "Đã kiểm tra");
        assertEquals("NOT_ELIGIBLE", status(), "COD chưa đối soát: bỏ giữ không đưa về Đủ điều kiện");

        // Cờ ELIGIBLE sai (vd. dữ liệu cũ) cũng không đủ: giải ngân tính lại điều kiện
        jdbc.update("update commerce.payout set status = 'ELIGIBLE' where payout_id = ?", payout);
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> finance.release(a, id)).getStatus());
        assertEquals(0, before.compareTo(sellerBalance()), "ví người bán không đổi");

        jdbc.update("insert into commerce.cod_reconciliation (order_id, received_amount, reconciled_by) values (?, 160000, ?)", order, a);
        finance.release(a, id);
        assertEquals("RELEASED", status());
        assertEquals(0, before.add(new java.math.BigDecimal("119200")).compareTo(sellerBalance()), "giải ngân đúng một lần");
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> finance.release(a, id)).getStatus());
    }

    @Test
    @DisplayName("Khoản giữ vì khiếu nại không bỏ giữ tay được")
    void complaintHoldCannotBeLiftedManually() {
        jdbc.update("update commerce.payout set status = 'ON_HOLD', hold_reason = 'Đơn đang có khiếu nại' where payout_id = ?", payout);
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> finance.unhold(a, "PAY-" + payout, "thử")).getStatus());
        assertEquals("ON_HOLD", status());
    }
}
