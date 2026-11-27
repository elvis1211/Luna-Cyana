package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.nexus.backend.order.service.SellerRevenueService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** Doanh thu Mua trên sàn của Seller: chỉ đơn bán thẳng của chính Seller, tách khỏi đấu giá. */
@SpringBootTest
@Transactional
class SellerRevenueIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired SellerRevenueService revenue;

    private long user() {
        String name = "zq-rev-" + UUID.randomUUID().toString().substring(0, 12);
        return jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
    }

    private long order(long buyer, long seller, String source, String status, int subtotal, int fee) {
        long address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, status)
                values (?, 'QA', '0912345678', 'HCM', 'Q1', 'Ben Nghe', '1 Le Loi', 'HOME', 'ACTIVE') returning address_id""", Long.class, buyer);
        return jdbc.queryForObject("""
                insert into commerce.orders (user_id, address_id, order_status, shipping_fee, tax, subtotal_amount, total_amount, source_type, seller_id, platform_fee)
                values (?, ?, ?, 30000, 0, ?, ? + 30000, ?, ?, ?) returning order_id""",
                Long.class, buyer, address, status, subtotal, subtotal, source, seller, fee);
    }

    @Test
    @SuppressWarnings("unchecked")
    @DisplayName("Tách đã bán / đang xử lý / huỷ; thực nhận = tiền hàng - phí; đã giải ngân theo payout RELEASED; đơn đấu giá không tính")
    void directSaleRevenue() {
        long buyer = user();
        long seller = user();
        long done = order(buyer, seller, "DIRECT_SALE", "COMPLETED", 500_000, 33_000);
        order(buyer, seller, "DIRECT_SALE", "DELIVERED", 200_000, 15_000);
        order(buyer, seller, "DIRECT_SALE", "CONFIRMED", 100_000, 9_000);
        order(buyer, seller, "DIRECT_SALE", "CANCELLED", 900_000, 57_000);
        order(buyer, seller, "DIRECT_SALE", "EXPIRED", 650_000, 42_000);
        long returned = order(buyer, seller, "DIRECT_SALE", "RETURN_REQUESTED", 300_000, 21_000);
        long warehouse = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values ('Revenue test', 'Test') returning warehouse_id",
                Long.class);
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                values ((select min(category_id) from catalog.category), 'Revenue return test', 300000, 'ACTIVE', 'APPROVED', 'DIRECT_SALE') returning product_id""",
                Long.class);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)", seller, warehouse, product);
        jdbc.update("""
                insert into ops.complaint (order_id, product_id, buyer_id, seller_id, reason, statement, status, return_to, returned_at, return_condition_ok)
                values (?, ?, ?, ?, 'NOT_AS_DESCRIBED', 'QA', 'AWAITING_RETURN', 'SELLER', now(), true)""", returned, product, buyer, seller);
        // Phí gửi trả Seller chịu: trừ khỏi thực nhận
        jdbc.update("insert into commerce.seller_charge (seller_id, order_id, kind, amount) values (?, ?, 'RETURN_SHIPPING', 20900)", seller, returned);
        order(buyer, seller, "AUCTION", "COMPLETED", 5_000_000, 0); // đấu giá: không thuộc doanh thu Mua trên sàn
        order(buyer, user(), "DIRECT_SALE", "COMPLETED", 777_000, 0); // Seller khác
        jdbc.update("""
                insert into commerce.payout (order_id, seller_id, source, product_name, gross_amount, commission_rate, platform_fee, net_amount,
                    payment_method, delivered_at, eligible_at, status, released_at)
                values (?, ?, 'DIRECT_SALE', 'QA', 500000, 0.06, 33000, 467000, 'WALLET', now(), now(), 'RELEASED', now())""", done, seller);

        Map<String, Object> r = revenue.directSale(seller);
        Map<?, ?> s = (Map<?, ?>) r.get("summary");
        assertEquals(0, new BigDecimal("700000").compareTo((BigDecimal) s.get("sold_gross")));
        assertEquals(0, new BigDecimal("48000").compareTo((BigDecimal) s.get("sold_fee")));
        assertEquals(0, new BigDecimal("631100").compareTo((BigDecimal) s.get("sold_net")), "652.000 - 20.900 phí gửi trả");
        assertEquals(0, new BigDecimal("20900").compareTo((BigDecimal) s.get("return_charges_open")));
        assertEquals(0, new BigDecimal("467000").compareTo((BigDecimal) s.get("paid_out")));
        assertEquals(0, new BigDecimal("185000").compareTo((BigDecimal) s.get("awaiting_payout")));
        assertEquals(0, new BigDecimal("100000").compareTo((BigDecimal) s.get("in_progress_gross")));
        assertEquals(2L, s.get("sold_count"));
        assertEquals(1L, s.get("in_progress_count"));
        assertEquals(1L, s.get("cancelled_count"));
        assertEquals(1L, s.get("expired_count"), "hết hạn thanh toán là nhóm riêng");
        assertEquals(1L, s.get("return_count"), "đơn đang trả hàng không tính vào doanh thu");
        assertEquals(6, ((List<?>) r.get("orders")).size(), "chỉ 6 đơn Mua trên sàn của Seller này");
        Map<?, ?> ret = ((List<Map<?, ?>>) r.get("orders")).stream().filter(o -> "RETURN".equals(o.get("bucket"))).findFirst().orElseThrow();
        assertEquals("AWAITING_RETURN", ((Map<?, ?>) ret.get("return")).get("status"));
        assertEquals(6, ((List<?>) r.get("months")).size());
        // Đơn huỷ: cho biết trạng thái thanh toán, không còn chỉ là một dòng gạch ngang
        Map<?, ?> cancelled = ((List<Map<?, ?>>) r.get("orders")).stream().filter(o -> "CANCELLED".equals(o.get("order_status"))).findFirst().orElseThrow();
        assertEquals("UNPAID", ((Map<?, ?>) cancelled.get("closed")).get("payment_status"));
    }
}
