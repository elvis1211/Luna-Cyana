package com.nexus.backend.staffops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.staffops.finance.StaffFinanceService;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Sprint 5 mục 8–9: hai Staff FINANCE giải ngân cùng một khoản song song trên PostgreSQL local → chỉ một lần cộng ví.
 * Dữ liệu phải commit nên tạo thật rồi dọn ở cleanUp (dòng audit append-only để lại).
 */
@SpringBootTest(properties = {"app.ops.generator.initial-delay=1h", "app.task.lease-check-interval-ms=3600000"})
@org.springframework.test.annotation.DirtiesContext(classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
class StaffPayoutConcurrencyTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired StaffFinanceService finance;

    private final List<Long> users = new ArrayList<>();
    private Long warehouse;
    private Long product;
    private Long order;
    private Long payout;

    @AfterEach
    void cleanUp() {
        if (payout != null) {
            jdbc.update("delete from ops.staff_task where ref_type = 'PAYOUT' and ref_id = ?", payout);
            jdbc.update("delete from commerce.payout where payout_id = ?", payout);
        }
        if (order != null) {
            jdbc.update("delete from trading.order_product where order_id = ?", order);
            jdbc.update("delete from commerce.orders where order_id = ?", order);
        }
        if (product != null) {
            jdbc.update("delete from catalog.inventory where product_id = ?", product);
            jdbc.update("delete from catalog.product where product_id = ?", product);
        }
        if (warehouse != null) {
            jdbc.update("delete from catalog.warehouse where warehouse_id = ?", warehouse);
        }
        for (Long u : users) {
            jdbc.update("delete from commerce.wallet_transaction where wallet_id in (select wallet_id from commerce.wallet where user_id = ?)", u);
            jdbc.update("delete from commerce.wallet where user_id = ?", u);
            jdbc.update("delete from identity.user_address where user_id = ?", u);
            jdbc.update("delete from identity.staff_group_member where user_id = ?", u);
            jdbc.update("delete from identity.role_user where user_id = ?", u);
            try {
                jdbc.update("delete from identity.users where user_id = ?", u);
            } catch (RuntimeException ignored) {
                // còn dòng audit append-only tham chiếu: giữ user test lại
            }
        }
    }

    private long user(String role, String... groups) {
        String name = "zq-pay-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        for (String g : groups) {
            jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, ?)", id, g);
        }
        users.add(id);
        return id;
    }

    @Test
    @DisplayName("2 thread giải ngân cùng khoản: một RELEASED, một 409, ví người bán cộng đúng một lần")
    void concurrentReleaseCreditsOnce() throws Exception {
        long seller = user("SELLER");
        long buyer = user("BUYER");
        long a = user("STAFF", "FINANCE");
        long b = user("STAFF", "FINANCE");
        warehouse = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values ('Payout concurrency test', 'Test') returning warehouse_id",
                Long.class);
        product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                values ((select min(category_id) from catalog.category), 'QA payout lot', 1000000, 'ACTIVE', 'APPROVED', 'DIRECT_SALE')
                returning product_id""", Long.class);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, sku, total_quantity) values (?, ?, ?, ?, 1)",
                seller, warehouse, product, "QA-PAY-" + product);
        long address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, status)
                values (?, 'QA', '0900000000', 'HCM', 'Q1', 'P1', '1 A', 'HOME', 'ACTIVE') returning address_id""", Long.class, buyer);
        order = jdbc.queryForObject("insert into commerce.orders (user_id, address_id, order_status, shipping_fee, tax, subtotal_amount, total_amount) values (?, ?, 'DELIVERED', 0, 0, 1000000, 1000000) returning order_id",
                Long.class, buyer, address);
        payout = jdbc.queryForObject("""
                insert into commerce.payout (order_id, seller_id, source, product_name, gross_amount, commission_rate, platform_fee, net_amount,
                    payment_method, delivered_at, eligible_at, status)
                values (?, ?, 'DIRECT_SALE', 'QA payout lot', 1000000, 0.06, 60000, 940000, 'WALLET', now() - interval '8 days',
                        now() - interval '1 day', 'ELIGIBLE') returning payout_id""", Long.class, order, seller);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Object>> results = new ArrayList<>();
        for (long staff : List.of(a, b)) {
            results.add(pool.submit(() -> {
                ready.countDown();
                go.await();
                try {
                    return (Object) finance.release(staff, "PAY-" + payout);
                } catch (ApiException ex) {
                    return ex;
                }
            }));
        }
        assertTrue(ready.await(10, TimeUnit.SECONDS));
        go.countDown();
        int ok = 0;
        int conflict = 0;
        for (Future<Object> f : results) {
            Object r = f.get(30, TimeUnit.SECONDS);
            if (r instanceof ApiException ex) {
                assertEquals(HttpStatus.CONFLICT, ex.getStatus());
                conflict++;
            } else {
                ok++;
            }
        }
        pool.shutdownNow();
        assertEquals(1, ok);
        assertEquals(1, conflict);
        assertEquals(0, new BigDecimal("940000").compareTo(jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, seller)));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id = t.wallet_id
                where w.user_id = ? and t.transaction_type = 'PAYOUT'""", Integer.class, seller));
    }
}
