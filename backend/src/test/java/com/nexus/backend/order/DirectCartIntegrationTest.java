package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.service.DirectCartService;
import com.nexus.backend.order.service.DirectCartService.Line;
import com.nexus.backend.order.service.DirectOrderLifecycleService;
import com.nexus.backend.order.service.DirectOrderService;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import com.nexus.backend.payment.service.GhnService;
import com.nexus.backend.payment.service.VnpayGateway;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

/** Giỏ Mua trên sàn nhiều Seller (mục 4.1, BR-CART-01): tách đơn theo Seller, VNPAY một lần, ghi nhận theo từng đơn. */
@SpringBootTest(properties = {
        "VNPAY_TMN_CODE=TESTTMN01",
        "VNPAY_HASH_SECRET=test-secret-for-direct-orders-0123456789",
        "VNPAY_RETURN_URL=http://localhost/vnpay-return",
        "VNPAY_QUERY_URL=http://127.0.0.1:9/querydr",
        "app.order.direct-sale.expiry-grace-minutes=0",
        "app.order.direct-sale.expiry-interval-ms=3600000",
        "app.auction.close-interval-ms=3600000"})
@Transactional
class DirectCartIntegrationTest {

    private static final BigDecimal SHIPPING = new BigDecimal("30000");
    private static final Address ADDRESS = new Address("Nguyen Van A", "0901234567", "1 Le Loi", "Ho Chi Minh", "Quan 1", "Ben Nghe");

    @Autowired DirectCartService cart;
    @Autowired DirectOrderService directOrders;
    @Autowired DirectOrderLifecycleService lifecycle;
    @Autowired VnpayGateway vnpay;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean GhnService ghn;

    long buyer;
    long sellerA;
    long sellerB;
    String a1;
    String a2;
    String b1;

    @BeforeEach
    void data() {
        for (String role : List.of("BUYER", "SELLER")) {
            jdbc.update("insert into identity.role (role_name) values (?) on conflict (role_name) do nothing", role);
        }
        when(ghn.quoteFee(anyList(), any())).thenReturn(SHIPPING);
        buyer = user("BUYER");
        sellerA = user("SELLER");
        sellerB = user("SELLER");
        a1 = product(sellerA, "300000", 5);
        a2 = product(sellerA, "200000", 5);
        b1 = product(sellerB, "1000000", 1);
    }

    @Test
    void signedGroupBrowserReturnConfirmsAllSellerOrdersAndFailureIsShownAsFailure() {
        var browserReturn = new com.nexus.backend.order.controller.DirectVnpayReturnController(jdbc, vnpay, directOrders, cart);
        cart.add(buyer, a1, 1);
        cart.add(buyer, b1, 1);
        var quote = cart.quote(buyer, List.of(), ADDRESS);
        BigDecimal amount = (BigDecimal) quote.get("total_amount");
        var placed = cart.checkout(buyer, UUID.randomUUID(), List.of(), ADDRESS, "VNPAY", amount, "127.0.0.1");
        String url = (String) placed.get("payment_url");
        var principal = new com.nexus.backend.common.security.AuthenticatedUser(buyer);
        var failed = browserReturn.verify(principal, ipn(reference(url), amount, false));
        assertEquals("FAILED", failed.get("payment_status"));
        var successful = browserReturn.verify(principal, ipn(reference(url), amount, true));
        assertEquals("PAID", successful.get("payment_status"));
        assertEquals(2, ((List<?>) successful.get("order_ids")).size());
        assertEquals("PAID", browserReturn.verify(principal, ipn(reference(url), amount, true)).get("payment_status"));
    }

    private long user(String role) {
        String name = "zq-dc-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        return id;
    }

    private String product(long seller, String price, int stock) {
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        long wh = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values (?, 'Test') returning warehouse_id",
                Long.class, "dc-" + UUID.randomUUID());
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel,
                    shipping_weight_grams, shipping_length_cm, shipping_width_cm, shipping_height_cm)
                values (?, ?, ?, 'ACTIVE', 'APPROVED', 'DIRECT_SALE', 500, 20, 15, 10) returning product_id""", Long.class, category, "dc-" + UUID.randomUUID(),
                new BigDecimal(price));
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, ?)", seller, wh, product, stock);
        return PublicId.format(PublicId.PRODUCT, product);
    }

    private int reserved(String product) {
        return jdbc.queryForObject("select sum(reserved_quantity) from catalog.inventory where product_id = ?", Integer.class,
                PublicId.parse(PublicId.PRODUCT, product));
    }

    private void fillCart() {
        cart.add(buyer, a1, 2);
        cart.add(buyer, a2, 1);
        cart.add(buyer, b1, 1);
    }

    /** 2 x 300k + 200k (Seller A) + 1.000k (Seller B) + 2 x ship 30k */
    private static final BigDecimal TOTAL = new BigDecimal("1860000");

    private List<Map<String, Object>> groupOrders(String checkoutId) {
        return jdbc.queryForList("""
                select order_id, seller_id, order_status, payment_status, platform_fee, total_amount, payment_deadline, idempotency_key
                from commerce.orders where checkout_group_id = ? order by order_id""", PublicId.parse(DirectCartService.GROUP_ID_PREFIX, checkoutId));
    }

    private static String reference(String paymentUrl) {
        for (String part : java.net.URI.create(paymentUrl).getRawQuery().split("&")) {
            if (part.startsWith("vnp_TxnRef=")) {
                return part.substring("vnp_TxnRef=".length());
            }
        }
        throw new AssertionError("no vnp_TxnRef");
    }

    private Map<String, String> ipn(String reference, BigDecimal amount, boolean success) {
        Map<String, String> fields = new TreeMap<>();
        fields.put("vnp_TmnCode", "TESTTMN01");
        fields.put("vnp_TxnRef", reference);
        fields.put("vnp_Amount", amount.movePointRight(2).toBigIntegerExact().toString());
        fields.put("vnp_ResponseCode", success ? "00" : "24");
        fields.put("vnp_TransactionStatus", success ? "00" : "02");
        fields.put("vnp_TransactionNo", "14000001");
        fields.put("vnp_SecureHash", vnpay.sign(VnpayGateway.canonical(fields)));
        return fields;
    }

    @Test
    void productWithoutParcelMeasurementsCannotBeAddedAndIsFlaggedInTheCart() {
        // Thiếu số đo đóng gói: chưa tính được phí GHN, không cho thêm vào giỏ; dòng đã có trong giỏ bị đánh dấu chưa mua được
        String bare = product(sellerA, "150000", 3);
        long id = PublicId.parse(PublicId.PRODUCT, bare);
        jdbc.update("update catalog.product set shipping_weight_grams = null where product_id = ?", id);
        ApiException rejected = assertThrows(ApiException.class, () -> cart.add(buyer, bare, 1));
        assertEquals(HttpStatus.CONFLICT, rejected.getStatus());
        assertEquals(DirectOrderService.MSG_NO_PARCEL_DATA, rejected.getMessage());

        jdbc.update("update catalog.product set shipping_weight_grams = 500 where product_id = ?", id);
        cart.add(buyer, bare, 1);
        jdbc.update("update catalog.product set shipping_weight_grams = null where product_id = ?", id);
        @SuppressWarnings("unchecked")
        Map<String, Object> line = ((List<Map<String, Object>>) ((List<Map<String, Object>>) cart.cart(buyer).get("sellers")).getFirst().get("items")).getFirst();
        assertEquals(false, line.get("purchasable"));
        assertEquals("MISSING_PARCEL_DATA", line.get("issue"));
    }

    @Test
    void cartGroupsBySellerAndChecksStock() {
        fillCart();
        Map<String, Object> view = cart.cart(buyer);
        assertEquals(2, ((List<?>) view.get("sellers")).size());
        assertEquals(4, view.get("item_count"));
        ApiException over = assertThrows(ApiException.class, () -> cart.add(buyer, b1, 1));
        assertEquals(HttpStatus.CONFLICT, over.getStatus());
        cart.update(buyer, a2, 0);
        assertEquals(3, cart.cart(buyer).get("item_count"));
        long own = jdbc.queryForObject("select user_id from catalog.inventory where product_id = ?", Long.class, PublicId.parse(PublicId.PRODUCT, a1));
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = 'BUYER'", own);
        assertThrows(ApiException.class, () -> cart.add(own, a1, 1), "seller cannot buy own product");
    }

    @Test
    void vnpayCheckoutSplitsPerSellerAndPaysOnce() {
        fillCart();
        Map<String, Object> quote = cart.quote(buyer, List.of(), ADDRESS);
        assertEquals(2, quote.get("order_count"));
        assertEquals(0, TOTAL.compareTo((BigDecimal) quote.get("total_amount")));

        UUID key = UUID.randomUUID();
        Map<String, Object> placed = cart.checkout(buyer, key, List.of(), ADDRESS, "VNPAY", TOTAL, "127.0.0.1");
        String checkout = (String) placed.get("checkout_id");
        String url = (String) placed.get("payment_url");
        assertNotNull(url);
        assertTrue(reference(url).startsWith(DirectCartService.GROUP_PREFIX));
        List<Map<String, Object>> orders = groupOrders(checkout);
        assertEquals(2, orders.size());
        // Mỗi đơn phí 6% + 3.000đ riêng: A = 6% x 800.000 + 3.000 = 51.000; B = 6% x 1.000.000 + 3.000 = 63.000
        Map<Long, BigDecimal> fees = new java.util.HashMap<>();
        orders.forEach(o -> fees.put(((Number) o.get("seller_id")).longValue(), (BigDecimal) o.get("platform_fee")));
        assertEquals(0, new BigDecimal("51000").compareTo(fees.get(sellerA)));
        assertEquals(0, new BigDecimal("63000").compareTo(fees.get(sellerB)));
        orders.forEach(o -> assertEquals("PAYMENT_PENDING", o.get("order_status")));
        assertEquals(2, reserved(a1));
        assertEquals(0, cart.cart(buyer).get("item_count"), "ordered products leave the cart");
        assertEquals(2L, jdbc.queryForObject("""
                select count(*) from commerce.payment p join commerce.orders o on o.order_id = p.order_id where o.checkout_group_id = ?""",
                Long.class, PublicId.parse(DirectCartService.GROUP_ID_PREFIX, checkout)), "one payment per order");

        // Gửi lại cùng key: đúng nhóm cũ
        assertEquals(checkout, cart.checkout(buyer, key, List.of(), ADDRESS, "VNPAY", TOTAL, "127.0.0.1").get("checkout_id"));
        // Thanh toán lại từ một đơn của nhóm mở lại link VNPAY cho cả nhóm (cùng số tiền của nhóm)
        String firstOrder = PublicId.format("ORD", ((Number) orders.get(0).get("order_id")).longValue());
        String retryUrl = directOrders.retryPayment(buyer, firstOrder, "127.0.0.1").paymentUrl();
        assertTrue(reference(retryUrl).startsWith(DirectCartService.GROUP_PREFIX));
        url = retryUrl;

        assertEquals("04", cart.ipn(ipn(reference(url), new BigDecimal("1000"), true)).get("RspCode"));
        assertEquals("00", cart.ipn(ipn(reference(url), TOTAL, true)).get("RspCode"));
        groupOrders(checkout).forEach(o -> {
            assertEquals("PENDING_CONFIRMATION", o.get("order_status"));
            assertEquals("PAID", o.get("payment_status"));
        });
        assertEquals("02", cart.ipn(ipn(reference(url), TOTAL, true)).get("RspCode"), "duplicate IPN recorded once");
        assertEquals("PAID", cart.group(buyer, checkout).get("status"));
    }

    @Test
    void expiredGroupReleasesStockOfEveryOrder() {
        fillCart();
        Map<String, Object> placed = cart.checkout(buyer, UUID.randomUUID(), List.of(), ADDRESS, "VNPAY", TOTAL, "127.0.0.1");
        String checkout = (String) placed.get("checkout_id");
        long group = PublicId.parse(DirectCartService.GROUP_ID_PREFIX, checkout);
        assertEquals(List.of(), directOrders.dueHolds(50).stream().filter(id -> groupOrders(checkout).stream()
                .anyMatch(o -> ((Number) o.get("order_id")).longValue() == id)).toList(), "single-order job skips group orders");
        jdbc.update("update commerce.checkout_group set payment_deadline = now() - interval '1 minute' where group_id = ?", group);
        jdbc.update("update commerce.orders set payment_deadline = now() - interval '1 minute' where checkout_group_id = ?", group);
        assertTrue(cart.dueGroups(50).contains(group));
        assertTrue(cart.expireGroup(group));
        groupOrders(checkout).forEach(o -> assertEquals("EXPIRED", o.get("order_status")));
        assertEquals(0, reserved(a1));
        assertEquals(0, reserved(b1));
        ApiException gone = assertThrows(ApiException.class, () -> cart.retryPayment(buyer, checkout, "127.0.0.1"));
        assertEquals(HttpStatus.GONE, gone.getStatus());
    }

    @Test
    void lateSuccessForExpiredGroupIsRefundedToTheWalletOnce() {
        fillCart();
        Map<String, Object> placed = cart.checkout(buyer, UUID.randomUUID(), List.of(), ADDRESS, "VNPAY", TOTAL, "127.0.0.1");
        String checkout = (String) placed.get("checkout_id");
        String ref = reference((String) placed.get("payment_url"));
        long group = PublicId.parse(DirectCartService.GROUP_ID_PREFIX, checkout);
        jdbc.update("update commerce.checkout_group set payment_deadline = now() - interval '1 minute' where group_id = ?", group);
        jdbc.update("update commerce.orders set payment_deadline = now() - interval '1 minute' where checkout_group_id = ?", group);
        assertTrue(cart.expireGroup(group));
        BigDecimal before = jdbc.query("select balance from commerce.wallet where user_id = ?",
                rs -> rs.next() ? rs.getBigDecimal(1) : BigDecimal.ZERO, buyer);

        assertEquals("02", cart.ipn(ipn(ref, TOTAL, true)).get("RspCode"));
        assertEquals("02", cart.ipn(ipn(ref, TOTAL, true)).get("RspCode"), "callback lặp không hoàn lần hai");

        assertEquals("LATE_SUCCESS", jdbc.queryForObject("select state from commerce.group_payment_attempt where reference = ?", String.class, ref));
        assertEquals(0, before.add(TOTAL).compareTo(jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, buyer)));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id = t.wallet_id
                where w.user_id = ? and t.transaction_type = 'REFUND' and t.amount = ?""", Integer.class, buyer, TOTAL));
        groupOrders(checkout).forEach(o -> assertEquals("EXPIRED", o.get("order_status")));
    }

    @Test
    void codCheckoutCreatesIndependentUnpaidOrdersAndMultiLineWaybill() {
        fillCart();
        ApiException changed = assertThrows(ApiException.class,
                () -> cart.checkout(buyer, UUID.randomUUID(), List.of(), ADDRESS, "COD", new BigDecimal("1"), "127.0.0.1"));
        assertEquals(HttpStatus.CONFLICT, changed.getStatus());

        Map<String, Object> placed = cart.checkout(buyer, UUID.randomUUID(), List.of(), ADDRESS, "COD", TOTAL, "127.0.0.1");
        assertEquals("PLACED", placed.get("status"));
        assertNull(placed.get("payment_url"));
        List<Map<String, Object>> orders = groupOrders((String) placed.get("checkout_id"));
        orders.forEach(o -> {
            assertEquals("PENDING_CONFIRMATION", o.get("order_status"));
            assertEquals("UNPAID", o.get("payment_status"));
        });

        long orderA = orders.stream().filter(o -> ((Number) o.get("seller_id")).longValue() == sellerA)
                .map(o -> ((Number) o.get("order_id")).longValue()).findFirst().orElseThrow();
        assertEquals(2L, jdbc.queryForObject("select count(*) from trading.order_product where order_id = ?", Long.class, orderA));
        // Hai dòng hàng của Seller A nằm ở hai kho: mỗi kho một vận đơn, COD chia theo kiện
        List<Long> warehouses = jdbc.queryForList("""
                select i.warehouse_id from trading.order_product op join catalog.inventory i on i.inventory_id = op.inventory_id
                where op.order_id = ? order by op.order_product_id""", Long.class, orderA);
        assertEquals(2, new java.util.HashSet<>(warehouses).size());
        when(ghn.createDirectWaybills(anyLong(), any(), anyList(), any())).thenReturn(List.of(
                new GhnService.ParcelWaybill(warehouses.get(0), "GHNDEMO-T1", true, new BigDecimal("620000"), null),
                new GhnService.ParcelWaybill(warehouses.get(1), "GHNDEMO-T2", true, new BigDecimal("210000"), null)));
        lifecycle.createWaybill(sellerA, PublicId.format("ORD", orderA));
        verify(ghn).createDirectWaybills(eq(orderA), any(), org.mockito.ArgumentMatchers.argThat((List<GhnService.Line> l) -> l.size() == 2),
                org.mockito.ArgumentMatchers.argThat((BigDecimal v) -> v.compareTo(new BigDecimal("830000")) == 0));
        assertEquals("GHNDEMO-T1, GHNDEMO-T2", jdbc.queryForObject("select waybill_code from commerce.orders where order_id = ?", String.class, orderA));
        List<Map<String, Object>> shipments = jdbc.queryForList(
                "select warehouse_id, tracking_number, cod_amount, shipping_fee from logistics.shipment where order_id = ? order by shipment_id", orderA);
        assertEquals(2, shipments.size());
        assertEquals(warehouses.get(1).longValue(), ((Number) shipments.get(1).get("warehouse_id")).longValue());
        assertEquals("GHNDEMO-T2", shipments.get(1).get("tracking_number"));
        assertEquals(0, new BigDecimal("830000").compareTo(((BigDecimal) shipments.get(0).get("cod_amount")).add((BigDecimal) shipments.get(1).get("cod_amount"))));
        assertEquals(0, SHIPPING.compareTo((BigDecimal) shipments.get(0).get("shipping_fee")));
    }

    @Test
    void selectedLinesOnlyAndEmptyCart() {
        assertThrows(ApiException.class, () -> cart.quote(buyer, List.of(), ADDRESS), "empty cart");
        fillCart();
        Map<String, Object> quote = cart.quote(buyer, List.of(new Line(b1, 1)), ADDRESS);
        assertEquals(1, quote.get("order_count"));
        assertEquals(0, new BigDecimal("1030000").compareTo((BigDecimal) quote.get("total_amount")));
    }

    @Test
    void walletCheckoutPaysEveryOrderFromTheWalletAtOnce() {
        fillCart();
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, ?, 0)", buyer, new BigDecimal("1859999"));
        ApiException poor = assertThrows(ApiException.class,
                () -> cart.checkout(buyer, UUID.randomUUID(), List.of(), ADDRESS, "WALLET", TOTAL, "127.0.0.1"));
        assertEquals(HttpStatus.PAYMENT_REQUIRED, poor.getStatus());
        assertEquals(0, reserved(a1));

        jdbc.update("update commerce.wallet set balance = 2000000 where user_id = ?", buyer);
        Map<String, Object> placed = cart.checkout(buyer, UUID.randomUUID(), List.of(), ADDRESS, "WALLET", TOTAL, "127.0.0.1");

        assertEquals("PAID", placed.get("status"));
        assertNull(placed.get("payment_url"));
        List<Map<String, Object>> orders = groupOrders((String) placed.get("checkout_id"));
        assertEquals(2, orders.size());
        orders.forEach(o -> {
            assertEquals("PENDING_CONFIRMATION", o.get("order_status"));
            assertEquals("PAID", o.get("payment_status"));
        });
        assertEquals(0, new BigDecimal("140000").compareTo(
                jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, buyer)));
        assertEquals(2L, jdbc.queryForObject("""
                select count(*) from commerce.wallet_transaction t join commerce.payment p on p.payment_id = t.payment_id
                join commerce.orders o on o.order_id = p.order_id
                where o.checkout_group_id = ? and t.transaction_type = 'PAYMENT'""", Long.class,
                PublicId.parse(DirectCartService.GROUP_ID_PREFIX, (String) placed.get("checkout_id"))), "mỗi đơn một bút toán trừ ví");
    }

    @Test
    void buyerCancelsPendingVnpayGroupAndStockReturnsAtOnce() {
        fillCart();
        Map<String, Object> placed = cart.checkout(buyer, UUID.randomUUID(), List.of(), ADDRESS, "VNPAY", TOTAL, "127.0.0.1");
        String checkout = (String) placed.get("checkout_id");
        String anyOrder = PublicId.format("ORD", ((Number) groupOrders(checkout).get(0).get("order_id")).longValue());
        assertEquals(1, reserved(b1));

        ApiException held = assertThrows(ApiException.class, () -> directOrders.place(buyer, UUID.randomUUID(),
                new com.nexus.backend.order.dto.request.DirectOrderRequest(b1, 1, ADDRESS, "COD", new BigDecimal("1030000")), "127.0.0.1"));
        assertEquals(DirectOrderService.CODE_PENDING_HOLD, ((com.nexus.backend.common.exception.CodedApiException) held).getCode());

        directOrders.cancelPendingPayment(buyer, anyOrder);

        groupOrders(checkout).forEach(o -> assertEquals("CANCELLED", o.get("order_status")));
        assertEquals(0, reserved(a1));
        assertEquals(0, reserved(b1));
        assertEquals(HttpStatus.GONE, assertThrows(ApiException.class, () -> cart.retryPayment(buyer, checkout, "127.0.0.1")).getStatus(),
                "nhóm đã huỷ không mở lại link VNPAY");
    }
}
