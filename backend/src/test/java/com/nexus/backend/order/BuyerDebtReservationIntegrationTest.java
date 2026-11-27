package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.order.repository.DirectOrderRepository;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** ORD-03: một khoản nợ ship (từ chối nhận COD) chỉ được cộng và thu qua đúng một đơn. */
@SpringBootTest
@Transactional
class BuyerDebtReservationIntegrationTest {

    static final BigDecimal DEBT = new BigDecimal("20900");

    @Autowired JdbcTemplate jdbc;
    @Autowired DirectOrderRepository orders;

    long buyer;
    long address;

    @BeforeEach
    void seed() {
        String name = "zq-debt-" + UUID.randomUUID().toString().substring(0, 12);
        buyer = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, status)
                values (?, 'QA', '0912345678', 'HCM', 'Q1', 'BN', '1 LL', 'HOME', 'ACTIVE') returning address_id""", Long.class, buyer);
        long refused = order("RETURNED");
        jdbc.update("insert into commerce.buyer_debt (buyer_id, order_id, amount, reason) values (?, ?, ?, 'Từ chối nhận COD')", buyer, refused, DEBT);
    }

    private long order(String status) {
        return jdbc.queryForObject("""
                insert into commerce.orders (user_id, address_id, order_status, shipping_fee, tax, subtotal_amount, total_amount, source_type)
                values (?, ?, ?, 20900, 0, 12000, 32900, 'DIRECT_SALE') returning order_id""", Long.class, buyer, address, status);
    }

    private String debtStatus() {
        return jdbc.queryForObject("select status from commerce.buyer_debt where buyer_id = ?", String.class, buyer);
    }

    @Test
    @DisplayName("Đơn đầu cộng nợ thì giữ chỗ; đơn sau không cộng lại; chỉ đơn giữ chỗ tất toán được")
    void debtIsCollectedByExactlyOneOrder() {
        assertEquals(0, DEBT.compareTo(orders.openDebt(buyer)));
        long first = order("PENDING_CONFIRMATION");
        orders.attachDebt(first, DEBT);
        assertEquals(0, BigDecimal.ZERO.compareTo(orders.openDebt(buyer)), "đơn sau không thấy khoản nợ đã được giữ");
        long second = order("PENDING_CONFIRMATION");
        assertThrows(ApiException.class, () -> orders.attachDebt(second, DEBT), "đặt đồng thời với tổng cũ: 409");

        orders.settleDebts(second);
        assertEquals("OPEN", debtStatus(), "đơn không giữ chỗ không tất toán được nợ");
        orders.settleDebts(first);
        assertEquals("SETTLED", debtStatus());
        assertEquals(first, jdbc.queryForObject("select settled_order_id from commerce.buyer_debt where buyer_id = ?", Long.class, buyer));
    }

    @Test
    @DisplayName("Đơn giữ chỗ bị huỷ thì khoản nợ dùng lại được cho đơn sau")
    void cancelledReservingOrderReleasesTheDebt() {
        long first = order("PENDING_CONFIRMATION");
        orders.attachDebt(first, DEBT);
        jdbc.update("update commerce.orders set order_status = 'CANCELLED' where order_id = ?", first);
        assertEquals(0, DEBT.compareTo(orders.openDebt(buyer)));
        long next = order("PENDING_CONFIRMATION");
        orders.attachDebt(next, DEBT);
        orders.settleDebts(next);
        assertEquals("SETTLED", debtStatus());
    }
}
