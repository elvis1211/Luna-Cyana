package com.nexus.backend.dashboard;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse.Kpi;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse.PaymentMethodRow;
import com.nexus.backend.dashboard.service.AdminDashboardService;
import java.math.BigDecimal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * Chạy trên PostgreSQL thật, dữ liệu tự tạo rồi rollback. Bảng không bị xoá trước nên so sánh theo chênh lệch:
 * lấy số liệu trước khi thêm dữ liệu, rồi kiểm tra phần tăng thêm.
 */
@SpringBootTest
@Transactional
class AdminDashboardQueryTest {

    @Autowired
    private AdminDashboardService service;
    @Autowired
    private JdbcTemplate jdbc;

    private long buyer;
    private long seller;
    private long category;
    private long warehouse;
    private long address;
    private long wallet;
    private long vnpay;

    @BeforeEach
    void seed() {
        buyer = user("zqdash_buyer");
        seller = user("zqdash_seller");
        category = jdbc.queryForObject("insert into catalog.category (category_name) values ('ZQDash') returning category_id", Long.class);
        warehouse = jdbc.queryForObject(
                "insert into catalog.warehouse (warehouse_name, warehouse_address) values ('zq', 'zq') returning warehouse_id", Long.class);
        address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail)
                values (?, 'zq', '0900000000', 'Đà Nẵng', 'zq', 'zq', 'zq') returning address_id
                """, Long.class, buyer);
        wallet = method("ZQ wallet");
        vnpay = method("ZQ vnpay");
    }

    private long user(String name) {
        return jdbc.queryForObject("insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.com");
    }

    private long method(String name) {
        return jdbc.queryForObject("insert into commerce.payment_method (method_name, provider_code) values (?, ?) returning method_id",
                Long.class, name, name);
    }

    /** Phiên ENDED của seller, closedDaysAgo ngày trước; tạo cùng lúc với thời điểm chốt. */
    private long endedAuction(String name, int closedDaysAgo) {
        long product = jdbc.queryForObject(
                "insert into catalog.product (category_id, product_name, price) values (?, ?, 1000) returning product_id",
                Long.class, category, name);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)",
                seller, warehouse, product);
        return jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, status, closed_at, created_at)
                values (?, now() - interval '40 day', now() - interval '39 day', 10, 100, 'ENDED',
                        now() - make_interval(days => ?), now() - make_interval(days => ?))
                returning auction_id
                """, Long.class, product, closedDaysAgo, closedDaysAgo);
    }

    private long order(long auction, String subtotal, String shippingFee, long method, String paymentStatus, int daysAgo) {
        long order = jdbc.queryForObject("""
                insert into commerce.orders (user_id, address_id, order_status, shipping_fee, subtotal_amount, total_amount)
                values (?, ?, 'PAID', ?::numeric, ?::numeric, ?::numeric) returning order_id
                """, Long.class, buyer, address, shippingFee, subtotal, subtotal);
        long product = jdbc.queryForObject("select product_id from auction.auction where auction_id = ?", Long.class, auction);
        jdbc.update("insert into trading.order_product (order_id, product_id, quantity, unit_price) values (?, ?, 1, ?::numeric)", order, product, subtotal);
        jdbc.update("insert into commerce.auction_settlement (auction_id, product_id, order_id) values (?, ?, ?)", auction, product, order);
        jdbc.update("""
                insert into commerce.payment (order_id, method_id, amount, currency, status, created_at, paid_at)
                values (?, ?, ?::numeric, 'VND', ?, now() - make_interval(days => ?),
                        case when ? = 'SUCCESS' then now() - make_interval(days => ?) end)
                """, order, method, subtotal, paymentStatus, daysAgo, paymentStatus, daysAgo);
        return order;
    }

    private void bid(long auction, int daysAgo) {
        jdbc.update("insert into trading.bid (user_id, auction_id, bid_amount, bid_time) values (?, ?, 500, now() - make_interval(days => ?))",
                buyer, auction, daysAgo);
    }

    private static Kpi kpi(AdminDashboardResponse data, String id) {
        return data.kpis().stream().filter(item -> item.id().equals(id)).findFirst().orElseThrow();
    }

    private static PaymentMethodRow row(AdminDashboardResponse data, String method) {
        return data.paymentMethods().stream().filter(item -> item.method().equals(method)).findFirst().orElseThrow();
    }

    private static void assertSameAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), () -> "expected " + expected + " but was " + actual);
    }

    @Test
    @DisplayName("GMV và phí ship: chỉ payment SUCCESS trong kỳ, kỳ trước tách riêng")
    void gmvCountsOnlySuccessfulPaymentsInPeriod() {
        AdminDashboardResponse before = service.get("30D");
        order(endedAuction("paid", 2), "1000000", "30000", wallet, "SUCCESS", 2);
        order(endedAuction("failed", 2), "9000000", "90000", vnpay, "FAILED", 2);
        order(endedAuction("pending", 2), "8000000", "80000", vnpay, "PENDING", 2);
        order(endedAuction("previous", 40), "500000", "10000", wallet, "SUCCESS", 40);

        AdminDashboardResponse after = service.get("30D");
        assertSameAmount("1000000", kpi(after, "gmv").value().subtract(kpi(before, "gmv").value()));
        assertSameAmount("30000", kpi(after, "shipping_revenue").value().subtract(kpi(before, "shipping_revenue").value()));
        assertSameAmount("500000", kpi(after, "gmv").previous().subtract(kpi(before, "gmv").previous()));
    }

    @Test
    @DisplayName("Thanh toán: tỉ lệ thành công bỏ qua PENDING; chưa có giao dịch thì null, không phải 0")
    void paymentSuccessRateIgnoresPending() {
        assertNull(row(service.get("30D"), "ZQ vnpay").successRate());

        order(endedAuction("a", 1), "1000000", "0", vnpay, "SUCCESS", 1);
        order(endedAuction("b", 1), "2000000", "0", vnpay, "SUCCESS", 1);
        order(endedAuction("c", 1), "3000000", "0", vnpay, "SUCCESS", 1);
        order(endedAuction("d", 1), "4000000", "0", vnpay, "FAILED", 1);
        order(endedAuction("e", 1), "5000000", "0", vnpay, "PENDING", 1);

        PaymentMethodRow vnpayRow = row(service.get("30D"), "ZQ vnpay");
        assertEquals(4, vnpayRow.transactions());
        assertEquals(0.75, vnpayRow.successRate());
        assertSameAmount("6000000", vnpayRow.volume());
        assertNull(vnpayRow.fees());
    }

    @Test
    @DisplayName("Sell-through và số bid: chỉ phiên đã có thanh toán thành công mới tính là bán được")
    void sellThroughCountsPaidAuctions() {
        AdminDashboardResponse before = service.get("7D");
        long paid = endedAuction("paid", 1);
        order(paid, "1000000", "0", wallet, "SUCCESS", 1);
        long unpaid = endedAuction("unpaid", 1);
        order(unpaid, "1000000", "0", vnpay, "PENDING", 1);
        endedAuction("nobids", 1);
        bid(paid, 2);
        bid(paid, 2);
        bid(unpaid, 2);

        AdminDashboardResponse after = service.get("7D");
        long closedBefore = before.auctions().closed();
        double soldBefore = closedBefore == 0 ? 0 : before.auctions().sellThroughRate() * closedBefore;
        double bidsBefore = closedBefore == 0 ? 0 : before.auctions().averageBids() * closedBefore;
        assertEquals(closedBefore + 3, after.auctions().closed());
        assertNotNull(after.auctions().sellThroughRate());
        assertEquals((soldBefore + 1) / (closedBefore + 3), after.auctions().sellThroughRate(), 1e-9);
        assertEquals((bidsBefore + 3) / (closedBefore + 3), after.auctions().averageBids(), 1e-9);
    }

    @Test
    @DisplayName("Người mới: tính theo lần đầu đặt giá / tạo phiên; đã hoạt động từ kỳ trước thì không tính lại")
    void newUsersCountFirstActivityOnly() {
        AdminDashboardResponse before = service.get("7D");
        long auction = endedAuction("first", 2);
        bid(auction, 2);
        bid(auction, 3);

        AdminDashboardResponse first = service.get("7D");
        assertEquals(before.users().newBuyers() + 1, first.users().newBuyers());
        assertEquals(before.users().newSellers() + 1, first.users().newSellers());
        assertEquals(before.users().activeBidders() + 1, first.users().activeBidders());

        bid(auction, 20);
        endedAuction("older", 20);
        AdminDashboardResponse second = service.get("7D");
        assertEquals(before.users().newBuyers(), second.users().newBuyers());
        assertEquals(before.users().newSellers(), second.users().newSellers());
        assertEquals(before.users().activeBidders() + 1, second.users().activeBidders());
    }

    @Test
    @DisplayName("Vận đơn: CREATED vào nhóm Pending, hiện tên lô và nơi đến; đơn chưa trả tiền bị loại")
    void shipmentsMapStatusAndSkipUnpaid() {
        AdminDashboardResponse before = service.get("7D");
        long paidOrder = order(endedAuction("ZQ Lot Paid", 1), "1000000", "0", wallet, "SUCCESS", 1);
        long unpaidOrder = order(endedAuction("ZQ Lot Unpaid", 1), "1000000", "0", vnpay, "PENDING", 1);
        jdbc.update("""
                insert into logistics.shipment (order_id, warehouse_id, carrier_name, tracking_number, status)
                values (?, ?, 'GHN', 'ZQTRACK', 'CREATED'), (?, ?, 'GHN', 'ZQHIDDEN', 'PENDING')
                """, paidOrder, warehouse, unpaidOrder, warehouse);

        AdminDashboardResponse after = service.get("7D");
        assertEquals(before.shipmentStatus().get("Pending") + 1, after.shipmentStatus().get("Pending"));
        var shipment = after.trackedShipments().stream().filter(item -> "ZQTRACK".equals(item.trackingCode())).findFirst().orElseThrow();
        assertEquals("Pending", shipment.status());
        assertEquals("ZQ Lot Paid", shipment.lot());
        assertEquals("Đà Nẵng", shipment.destination());
        assertEquals(0, after.trackedShipments().stream().filter(item -> "ZQHIDDEN".equals(item.trackingCode())).count());
    }

    @Test
    @DisplayName("Số chưa ghi nhận là null; kỳ sai: 400; số điểm xu hướng theo kỳ")
    void untrackedFiguresAndPeriods() {
        AdminDashboardResponse data = service.get("90D");
        assertNull(kpi(data, "net_revenue").value());
        assertNull(data.escrow());
        assertNull(data.settlements());
        assertNull(data.cashFlow());
        assertNull(data.carriers());
        assertEquals(13, kpi(data, "gmv").trend().size());
        assertEquals(30, kpi(service.get("30D"), "gmv").trend().size());
        assertThrows(ApiException.class, () -> service.get("1Y"));
    }
}
