package com.nexus.backend.reputation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.repository.OrderRepository;
import com.nexus.backend.order.service.OrderReceiptService;
import com.nexus.backend.staffops.support.ComplaintService;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Buyer xác nhận đã nhận hàng (chốt 25/11/2026): đơn hoàn tất ngay, mất quyền Return, payout và +2 điểm xét ngay.
 * Nằm ở gói reputation để gọi được ReputationBonusJob.candidates().
 */
@SpringBootTest
@Transactional
class OrderReceiptConfirmIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired OrderReceiptService receipts;
    @Autowired ComplaintService complaints;
    @Autowired ReputationService reputation;
    @Autowired TransactionTemplate tx;

    private long warehouse;

    @BeforeEach
    void createWarehouse() {
        warehouse = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values ('Receipt test', 'Test') returning warehouse_id",
                Long.class);
    }

    private long user(String role) {
        String name = "zq-rcpt-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        return id;
    }

    private long product(long seller) {
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                values ((select min(category_id) from catalog.category), 'QA receipt lot', 500000, 'ACTIVE', 'APPROVED', 'DIRECT_SALE') returning product_id""",
                Long.class);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)",
                seller, warehouse, product);
        return product;
    }

    /** Đơn đã giao hôm qua (còn 6 ngày Return) */
    private long deliveredOrder(long buyer, long product, String source) {
        long address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, status)
                values (?, 'QA Buyer', '0912345678', 'HCM', 'Q1', 'Ben Nghe', '1 Le Loi', 'HOME', 'ACTIVE') returning address_id""", Long.class, buyer);
        long order = jdbc.queryForObject("""
                insert into commerce.orders (user_id, address_id, order_status, shipping_fee, tax, subtotal_amount, total_amount, source_type)
                values (?, ?, 'DELIVERED', 30000, 0, 500000, 530000, ?) returning order_id""", Long.class, buyer, address, source);
        jdbc.update("insert into trading.order_product (order_id, product_id, quantity, unit_price) values (?, ?, 1, 500000)", order, product);
        jdbc.update("""
                insert into logistics.shipment (order_id, warehouse_id, carrier_name, shipping_fee, status, delivered_at)
                values (?, ?, 'GHN', 30000, 'DELIVERED', now() - interval '1 day')""", order, warehouse);
        return order;
    }

    private static String id(long order) {
        return PublicId.format(OrderRepository.ORDER_PREFIX, order);
    }

    @Test
    @DisplayName("Xác nhận sớm: COMPLETED ngay, payout đủ điều kiện ngay, +2 điểm xét ngay, không mở Return được nữa")
    void confirmCompletesAndClosesReturn() {
        long buyer = user("BUYER");
        long seller = user("SELLER");
        long product = product(seller);
        long order = deliveredOrder(buyer, product, "DIRECT_SALE");
        jdbc.update("""
                insert into commerce.payout (order_id, seller_id, source, product_name, gross_amount, commission_rate, platform_fee, net_amount,
                    payment_method, delivered_at, eligible_at, status)
                values (?, ?, 'DIRECT_SALE', 'QA receipt lot', 500000, 0.06, 33000, 467000, 'WALLET', now() - interval '1 day', now() + interval '6 days',
                        'NOT_ELIGIBLE')""", order, seller);
        ReputationBonusJob job = new ReputationBonusJob(jdbc, reputation, tx);
        assertFalse(job.candidates().stream().anyMatch(c -> c.orderId() == order), "chưa xác nhận, chưa đủ 7 ngày: chưa xét +2");

        receipts.confirmReceived(buyer, id(order));

        assertEquals("COMPLETED", jdbc.queryForObject("select order_status from commerce.orders where order_id = ?", String.class, order));
        assertTrue(jdbc.queryForObject("select eligible_at <= now() from commerce.payout where order_id = ?", Boolean.class, order),
                "payout không chờ hết thời gian giữ tiền");
        assertTrue(job.candidates().stream().anyMatch(c -> c.orderId() == order && c.role() == ReputationRole.BUYER));
        assertTrue(job.candidates().stream().anyMatch(c -> c.orderId() == order && c.role() == ReputationRole.SELLER));

        ApiException closed = assertThrows(ApiException.class, () -> complaints.create(buyer, id(order), PublicId.format(PublicId.PRODUCT, product),
                null, "DEFECTIVE", "Sản phẩm không hoạt động sau khi mở hộp kiểm tra", true,
                List.of(new MockMultipartFile("evidence", "a.jpg", "image/jpeg", new byte[] {1, 2, 3}))));
        assertEquals(HttpStatus.CONFLICT, closed.getStatus());

        ApiException again = assertThrows(ApiException.class, () -> receipts.confirmReceived(buyer, id(order)));
        assertEquals(HttpStatus.CONFLICT, again.getStatus(), "đã hoàn tất thì không xác nhận lần nữa");
    }

    @Test
    @DisplayName("Đơn người khác 404; đơn chưa giao 409")
    void onlyOwnDeliveredOrders() {
        long buyer = user("BUYER");
        long order = deliveredOrder(buyer, product(user("SELLER")), "DIRECT_SALE");
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> receipts.confirmReceived(user("BUYER"), id(order))).getStatus());
        jdbc.update("update commerce.orders set order_status = 'SHIPPING' where order_id = ?", order);
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> receipts.confirmReceived(buyer, id(order))).getStatus());
    }

    @Test
    @DisplayName("Đơn đấu giá: Buyer xác nhận được; không xác nhận thì hết 7 ngày hệ thống tự hoàn tất")
    void auctionOrdersConfirmOrAutoComplete() {
        long buyer = user("BUYER");
        long seller = user("SELLER");
        long confirmed = deliveredOrder(buyer, product(seller), "AUCTION");
        receipts.confirmReceived(buyer, id(confirmed));
        assertEquals("COMPLETED", jdbc.queryForObject("select order_status from commerce.orders where order_id = ?", String.class, confirmed));

        long waiting = deliveredOrder(buyer, product(seller), "AUCTION");
        assertFalse(receipts.dueAuctionCompletion().contains(waiting), "mới giao 1 ngày");
        jdbc.update("update logistics.shipment set delivered_at = now() - interval '8 days' where order_id = ?", waiting);
        assertTrue(receipts.dueAuctionCompletion().contains(waiting));
        assertTrue(receipts.completeAuction(waiting));
        assertEquals("COMPLETED", jdbc.queryForObject("select order_status from commerce.orders where order_id = ?", String.class, waiting));
        assertEquals(0, new BigDecimal(jdbc.queryForObject("select count(*) from commerce.orders where order_id = ? and receipt_confirmed_at is not null",
                Integer.class, waiting)).intValue(), "tự hoàn tất không phải Buyer xác nhận");
    }
}
