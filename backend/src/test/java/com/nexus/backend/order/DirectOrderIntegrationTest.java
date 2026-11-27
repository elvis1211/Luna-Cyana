package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.dto.request.DirectOrderRequest;
import com.nexus.backend.order.dto.response.DirectOrderPlacedResponse;
import com.nexus.backend.order.service.DirectOrderService;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import com.nexus.backend.payment.service.GhnService;
import com.nexus.backend.payment.service.VnpayGateway;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import com.nexus.backend.common.exception.CodedApiException;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * Đặt mua giá cố định trên PostgreSQL local (không Testcontainers). Dữ liệu được COMMIT thật vì có ca hai thread;
 * mỗi ca tự dọn ở @AfterEach. GHN được mock (phí cố định); VNPAY dùng chữ ký thật với khoá test, QueryDR trỏ tới cổng
 * không mở để mô phỏng "chưa rõ kết quả".
 */
@SpringBootTest(properties = {
        "VNPAY_TMN_CODE=TESTTMN01",
        "VNPAY_HASH_SECRET=test-secret-for-direct-orders-0123456789",
        "VNPAY_RETURN_URL=http://localhost/vnpay-return",
        "VNPAY_QUERY_URL=http://127.0.0.1:9/querydr",
        "app.order.direct-sale.hold-minutes=15",
        "app.order.direct-sale.expiry-grace-minutes=0",
        "app.order.direct-sale.expiry-interval-ms=3600000",
        "app.auction.close-interval-ms=3600000"})
@org.springframework.test.annotation.DirtiesContext(classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
class DirectOrderIntegrationTest {

    private static final BigDecimal PRICE = new BigDecimal("100000.00");
    private static final BigDecimal SHIPPING = new BigDecimal("30000.00");

    @Autowired
    private DirectOrderService service;
    @Autowired
    private VnpayGateway vnpay;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired private com.nexus.backend.order.repository.DirectOrderRepository repository;
    @Autowired private com.nexus.backend.order.service.OrderService orderReads;
    @Autowired private com.nexus.backend.order.service.DirectOrderLifecycleService lifecycle;
    @Autowired private org.springframework.web.context.WebApplicationContext context;
    @Autowired private com.nexus.backend.common.security.JwtService jwt;
    @Autowired @org.springframework.beans.factory.annotation.Qualifier("springSecurityFilterChain") private jakarta.servlet.Filter security;
    @MockitoBean
    private GhnService ghn;

    private final List<Long> users = new ArrayList<>();
    private final List<Long> products = new ArrayList<>();
    private final List<Long> warehouses = new ArrayList<>();

    @BeforeEach
    void ghnQuote() {
        when(ghn.quoteFee(anyLong(), anyString(), any(), anyInt(), any(), anyLong())).thenReturn(SHIPPING);
    }

    @AfterEach
    void cleanUp() {
        for (Long p : products) {
            List<Long> orders = jdbc.queryForList("select distinct order_id from trading.order_product where product_id = ?",
                    Long.class, p);
            for (Long o : orders) {
                jdbc.update("delete from commerce.direct_payment_attempt where order_id = ?", o);
                jdbc.update("delete from commerce.wallet_transaction where payment_id in "
                        + "(select payment_id from commerce.payment where order_id = ?)", o);
                jdbc.update("delete from commerce.refund where payment_id in "
                        + "(select payment_id from commerce.payment where order_id = ?)", o);
                jdbc.update("delete from commerce.payment_transaction where payment_id in "
                        + "(select payment_id from commerce.payment where order_id = ?)", o);
                jdbc.update("delete from commerce.payment where order_id = ?", o);
                jdbc.update("delete from commerce.order_status_history where order_id = ?", o);
                jdbc.update("delete from trading.order_product where order_id = ?", o);
                Long address = jdbc.queryForObject("select address_id from commerce.orders where order_id = ?", Long.class, o);
                jdbc.update("delete from commerce.orders where order_id = ?", o);
                jdbc.update("delete from identity.user_address where address_id = ?", address);
            }
            jdbc.update("delete from catalog.inventory where product_id = ?", p);
            jdbc.update("delete from catalog.product where product_id = ?", p);
        }
        for (Long w : warehouses) {
            jdbc.update("delete from catalog.warehouse where warehouse_id = ?", w);
        }
        for (Long u : users) {
            jdbc.update("delete from commerce.wallet_transaction where wallet_id in (select wallet_id from commerce.wallet where user_id = ?)", u);
            jdbc.update("delete from commerce.wallet where user_id = ?", u);
            jdbc.update("delete from identity.role_user where user_id = ?", u);
            jdbc.update("delete from identity.users where user_id = ?", u);
        }
    }

    // ------------------------------------------------------------------ dữ liệu

    private long user(String role, boolean verified) {
        String name = "zq-direct-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("""
                insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, ?)
                returning user_id""", Long.class, name, name + "@example.test", verified);
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?",
                id, role);
        users.add(id);
        return id;
    }

    /** Migration chỉ seed ADMIN/STAFF; BUYER/SELLER có sẵn trên DB dev, DB tạo mới thì thêm (không đổi gì nếu đã có). */
    @BeforeEach
    void roles() {
        for (String role : List.of("BUYER", "SELLER")) {
            jdbc.update("insert into identity.role (role_name) values (?) on conflict (role_name) do nothing", role);
        }
    }

    private long buyer() {
        return user("BUYER", true);
    }

    private record Item(long productId, long sellerId) {
        String publicId() {
            return PublicId.format(PublicId.PRODUCT, productId);
        }
    }

    private Item product(int stock, String reviewStatus, String channel) {
        long seller = user("SELLER", true);
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        long warehouse = jdbc.queryForObject("""
                insert into catalog.warehouse (warehouse_name, warehouse_address) values (?, 'Test') returning warehouse_id""",
                Long.class, "direct-" + UUID.randomUUID());
        warehouses.add(warehouse);
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                values (?, ?, ?, 'ACTIVE', ?, ?) returning product_id""",
                Long.class, category, "direct-" + UUID.randomUUID(), PRICE, reviewStatus, channel);
        products.add(product);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, ?)",
                seller, warehouse, product, stock);
        return new Item(product, seller);
    }

    private Item product(int stock) {
        return product(stock, "APPROVED", "DIRECT_SALE");
    }

    private static final Address ADDRESS = new Address("Nguyen Van A", "0901234567", "1 Le Loi", "Ho Chi Minh", "Quan 1", "Ben Nghe");

    private static DirectOrderRequest request(Item item, int quantity, String method) {
        BigDecimal total = PRICE.multiply(BigDecimal.valueOf(quantity)).add(SHIPPING);
        return new DirectOrderRequest(item.publicId(), quantity, ADDRESS, method, total);
    }

    private DirectOrderPlacedResponse place(long buyer, Item item, int quantity, String method) {
        return service.place(buyer, UUID.randomUUID(), request(item, quantity, method), "127.0.0.1");
    }

    private int reserved(Item item) {
        return jdbc.queryForObject("select sum(reserved_quantity) from catalog.inventory where product_id = ?",
                Integer.class, item.productId());
    }

    private static long orderId(DirectOrderPlacedResponse r) {
        return PublicId.parse("ORD", r.order().orderId());
    }

    private Map<String, Object> order(long orderId) {
        return jdbc.queryForMap("""
                select order_status, payment_status, payment_method_code, source_type, platform_fee, shipping_fee,
                       subtotal_amount, total_amount, payment_deadline, seller_id
                from commerce.orders where order_id = ?""", orderId);
    }

    private static String reference(String paymentUrl) {
        for (String part : java.net.URI.create(paymentUrl).getRawQuery().split("&")) {
            if (part.startsWith("vnp_TxnRef=")) {
                return part.substring("vnp_TxnRef=".length());
            }
        }
        throw new AssertionError("no vnp_TxnRef in " + paymentUrl);
    }

    /** IPN đã ký đúng như VNPAY gửi. */
    private Map<String, String> ipn(String reference, BigDecimal amount, boolean success, String transactionNo) {
        Map<String, String> fields = new TreeMap<>();
        fields.put("vnp_TmnCode", "TESTTMN01");
        fields.put("vnp_TxnRef", reference);
        fields.put("vnp_Amount", amount.movePointRight(2).toBigIntegerExact().toString());
        fields.put("vnp_ResponseCode", success ? "00" : "24");
        fields.put("vnp_TransactionStatus", success ? "00" : "02");
        fields.put("vnp_TransactionNo", transactionNo);
        fields.put("vnp_SecureHash", vnpay.sign(VnpayGateway.canonical(fields)));
        return fields;
    }

    private static void assertStatus(HttpStatus expected, ApiException ex) {
        assertEquals(expected, ex.getStatus(), ex.getMessage());
    }

    // ------------------------------------------------------------------ AC-01, AC-05

    @Test
    @DisplayName("AC-01/AC-05: đặt mua VNPAY giữ hàng 15 phút, lưu phí sàn 6% + 3.000đ không tính trên phí ship")
    void vnpayOrderHoldsStock() {
        Item item = product(2);
        long b = buyer();
        UUID key = UUID.randomUUID();
        // Cắt về micro giây như cột timestamptz của Postgres, tránh hụt vài trăm nano giây khi so với hạn đọc lại từ DB
        OffsetDateTime before = OffsetDateTime.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);

        DirectOrderPlacedResponse placed = service.place(b, key, request(item, 1, "VNPAY"), "127.0.0.1");

        long id = orderId(placed);
        Map<String, Object> row = order(id);
        assertEquals("PAYMENT_PENDING", row.get("order_status"));
        assertEquals("PENDING", row.get("payment_status"));
        assertEquals("VNPAY", row.get("payment_method_code"));
        assertEquals("DIRECT_SALE", row.get("source_type"));
        assertEquals(item.sellerId(), ((Number) row.get("seller_id")).longValue());
        assertEquals(0, new BigDecimal("9000").compareTo((BigDecimal) row.get("platform_fee")),
                "6% x 100.000 + 3.000 = 9.000; nếu tính cả ship (130.000) sẽ là 10.800");
        assertEquals(0, SHIPPING.compareTo((BigDecimal) row.get("shipping_fee")));
        assertEquals(0, new BigDecimal("130000").compareTo((BigDecimal) row.get("total_amount")));
        assertEquals(1, reserved(item));

        assertNotNull(placed.paymentUrl());
        assertTrue(reference(placed.paymentUrl()).startsWith(DirectOrderService.REFERENCE_PREFIX));
        Duration hold = Duration.between(before, placed.holdExpiresAt());
        // hạn = lúc tạo đơn + 15 phút (đọc từ cấu hình); "before" lấy trước lúc tạo đơn nên khoảng đo được >= 15 phút
        assertTrue(hold.compareTo(Duration.ofMinutes(15)) >= 0 && hold.compareTo(Duration.ofMinutes(16)) < 0, hold.toString());

        // Gửi lại cùng Idempotency-Key: đúng đơn cũ, không giữ thêm hàng
        DirectOrderPlacedResponse again = service.place(b, key, request(item, 1, "VNPAY"), "127.0.0.1");
        assertEquals(placed.order().orderId(), again.order().orderId());
        assertEquals(placed.paymentUrl(), again.paymentUrl());
        assertEquals(1, reserved(item));
    }

    @Test
    @DisplayName("Tồn kho đủ thì đặt được; thiếu thì 409 và không giữ hàng")
    void stockSufficientAndInsufficient() {
        Item item = product(2);
        long b = buyer();
        ApiException ex = assertThrows(ApiException.class, () -> place(b, item, 3, "COD"));
        assertStatus(HttpStatus.CONFLICT, ex);
        assertEquals(DirectOrderService.MSG_OUT_OF_STOCK, ex.getMessage());
        assertEquals(0, reserved(item));

        place(b, item, 2, "COD");
        assertEquals(2, reserved(item));
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> place(b, item, 1, "COD")));
    }

    // ------------------------------------------------------------------ AC-02

    @Test
    @DisplayName("AC-02: hai Buyer cùng mua món cuối cùng thì chỉ một người thành công")
    void twoBuyersLastItem() throws Exception {
        Item item = product(1);
        long a = buyer();
        long b = buyer();
        CyclicBarrier start = new CyclicBarrier(2);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Future<Object>> results = new ArrayList<>();
            for (long buyer : List.of(a, b)) {
                results.add(pool.submit(() -> {
                    start.await(10, TimeUnit.SECONDS);
                    try {
                        return place(buyer, item, 1, "VNPAY");
                    } catch (ApiException ex) {
                        return ex;
                    }
                }));
            }
            List<Object> all = List.of(results.get(0).get(20, TimeUnit.SECONDS), results.get(1).get(20, TimeUnit.SECONDS));
            assertEquals(1, all.stream().filter(DirectOrderPlacedResponse.class::isInstance).count(), all.toString());
            ApiException loser = (ApiException) all.stream().filter(ApiException.class::isInstance).findFirst().orElseThrow();
            assertStatus(HttpStatus.CONFLICT, loser);
            assertEquals(DirectOrderService.MSG_OUT_OF_STOCK, loser.getMessage());
            assertEquals(1, reserved(item));
            assertEquals(1, jdbc.queryForObject("select count(*) from trading.order_product where product_id = ?",
                    Long.class, item.productId()));
        } finally {
            pool.shutdownNow();
        }
    }

    // ------------------------------------------------------------------ AC-03, AC-04

    @Test
    void signedBrowserReturnRequiresOwnerAndDoesNotNeedIpnToConfirmPayment() throws Exception {
        var mvc = org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(context)
                .addFilters(security).build();
        Item item = product(1);
        long b = buyer();
        long other = buyer();
        var placed = place(b, item, 1, "VNPAY");
        Map<String, String> fields = ipn(reference(placed.paymentUrl()), new BigDecimal("130000"), true, "14111111");
        var ownerCookie = new jakarta.servlet.http.Cookie(com.nexus.backend.common.security.AuthCookieFactory.ACCESS_COOKIE,
                jwt.createAccessToken(b, List.of("BUYER"), List.of()));
        var otherCookie = new jakarta.servlet.http.Cookie(com.nexus.backend.common.security.AuthCookieFactory.ACCESS_COOKIE,
                jwt.createAccessToken(other, List.of("BUYER"), List.of()));
        var mapper = new tools.jackson.databind.ObjectMapper();
        Map<String, String> forged = new TreeMap<>(fields);
        forged.put("vnp_ResponseCode", "24");
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/orders/vnpay/return")
                .cookie(ownerCookie).contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(forged)))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/orders/vnpay/return")
                .cookie(otherCookie).contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(fields)))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isNotFound());
        assertEquals("PENDING", order(orderId(placed)).get("payment_status"));
        for (int i = 0; i < 2; i++) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/orders/vnpay/return")
                    .cookie(ownerCookie).contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(fields)))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.payment_status").value("PAID"));
        }
        assertEquals("PAID", order(orderId(placed)).get("payment_status"));
        assertEquals(1L, jdbc.queryForObject("select count(*) from commerce.payment_transaction t join commerce.payment p on p.payment_id=t.payment_id where p.order_id=? and t.txn_type='VNPAY_IPN'", Long.class, orderId(placed)));
    }

    @Test
    @DisplayName("AC-03/AC-04: callback VNPAY gửi lặp chỉ ghi nhận một lần; đơn đã thu tiền và chờ Seller, hàng vẫn giữ")
    void duplicateCallback() {
        Item item = product(1);
        long b = buyer();
        DirectOrderPlacedResponse placed = place(b, item, 1, "VNPAY");
        long id = orderId(placed);
        String ref = reference(placed.paymentUrl());
        BigDecimal total = new BigDecimal("130000");

        assertEquals("00", service.ipn(ipn(ref, total, true, "14000001")).get("RspCode"));
        assertEquals("02", service.ipn(ipn(ref, total, true, "14000001")).get("RspCode"));

        Map<String, Object> row = order(id);
        assertEquals("PENDING_CONFIRMATION", row.get("order_status"));
        assertEquals("PAID", row.get("payment_status"));
        assertEquals("SUCCESS", jdbc.queryForObject("select status from commerce.payment where order_id = ?", String.class, id));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from commerce.payment_transaction t join commerce.payment p on p.payment_id = t.payment_id
                where p.order_id = ? and t.txn_type = 'VNPAY_IPN'""", Long.class, id));
        assertEquals(1, reserved(item), "hàng đã bán cho đơn, không trả lại vào tồn");

        // Đã thanh toán thì job hết hạn không động tới
        jdbc.update("update commerce.orders set payment_deadline = now() - interval '1 minute' where order_id = ?", id);
        assertFalse(service.expireHold(id));
        assertEquals(1, reserved(item));
        // Chữ ký sai bị từ chối
        Map<String, String> forged = new TreeMap<>(ipn(ref, total, true, "14000002"));
        forged.put("vnp_Amount", "100");
        assertEquals("97", service.ipn(forged).get("RspCode"));
    }

    @Test
    @DisplayName("AC-03: quá hạn giữ hàng thì trả lại tồn một lần; callback thành công đến muộn không ghi nhận thanh toán")
    void holdExpiryReturnsStock() {
        Item item = product(1);
        long b = buyer();
        DirectOrderPlacedResponse placed = place(b, item, 1, "VNPAY");
        long id = orderId(placed);
        assertEquals(1, reserved(item));
        assertFalse(service.expireHold(id), "chưa tới hạn thì không trả hàng");

        jdbc.update("update commerce.orders set payment_deadline = now() - interval '1 second' where order_id = ?", id);
        assertTrue(service.dueHolds(100).contains(id));
        assertTrue(service.expireHold(id));
        assertFalse(service.expireHold(id), "job chạy lặp không trả hàng hai lần");

        assertEquals(0, reserved(item));
        Map<String, Object> row = order(id);
        assertEquals("EXPIRED", row.get("order_status"));
        assertEquals("UNPAID", row.get("payment_status"));
        assertEquals("EXPIRED", jdbc.queryForObject(
                "select state from commerce.direct_payment_attempt where order_id = ?", String.class, id));

        assertEquals("02", service.ipn(ipn(reference(placed.paymentUrl()), new BigDecimal("130000"), true, "14000003"))
                .get("RspCode"));
        assertEquals("UNPAID", order(id).get("payment_status"));
        assertStatus(HttpStatus.GONE, assertThrows(ApiException.class,
                () -> service.retryPayment(b, placed.order().orderId(), "127.0.0.1")));
        // Hàng đã về kho nên Buyer khác mua được
        place(buyer(), item, 1, "COD");
    }

    @Test
    @DisplayName("Thanh toán lại trong hạn mở link mới nhưng không gia hạn 15 phút gốc; thanh toán thất bại vẫn giữ hàng")
    void retryKeepsOriginalDeadline() {
        Item item = product(1);
        long b = buyer();
        DirectOrderPlacedResponse placed = place(b, item, 1, "VNPAY");
        long id = orderId(placed);
        String first = reference(placed.paymentUrl());

        assertEquals("00", service.ipn(ipn(first, new BigDecimal("130000"), false, "0")).get("RspCode"));
        assertEquals("PAYMENT_PENDING", order(id).get("order_status"));
        assertEquals(1, reserved(item));

        DirectOrderPlacedResponse retry = service.retryPayment(b, placed.order().orderId(), "127.0.0.1");
        assertEquals(placed.holdExpiresAt(), retry.holdExpiresAt(), "thanh toán lại không gia hạn giữ hàng");
        assertEquals("FAILED", jdbc.queryForObject(
                "select state from commerce.direct_payment_attempt where reference = ?", String.class, first));
        String second = reference(retry.paymentUrl());
        assertNotEquals(first, second);

        assertEquals("00", service.ipn(ipn(second, new BigDecimal("130000"), true, "14000004")).get("RspCode"));
        assertEquals("PAID", order(id).get("payment_status"));
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class,
                () -> service.retryPayment(b, placed.order().orderId(), "127.0.0.1")));
    }

    @Test
    @DisplayName("AC-04: COD tạo đơn chờ Seller xác nhận, Payment UNPAID, giữ hàng không hết hạn")
    void codOrder() {
        Item item = product(1);
        long b = buyer();
        DirectOrderPlacedResponse placed = place(b, item, 1, "COD");
        long id = orderId(placed);
        Map<String, Object> row = order(id);
        assertEquals("PENDING_CONFIRMATION", row.get("order_status"));
        assertEquals("UNPAID", row.get("payment_status"));
        assertEquals("COD", row.get("payment_method_code"));
        assertNull(row.get("payment_deadline"));
        assertNull(placed.paymentUrl());
        assertEquals(0, new BigDecimal("9000").compareTo((BigDecimal) row.get("platform_fee")));
        assertEquals("UNPAID", jdbc.queryForObject("""
                select p.status from commerce.payment p join commerce.payment_method m on m.method_id = p.method_id
                where p.order_id = ? and m.provider_code = 'COD'""", String.class, id));
        assertEquals(1, reserved(item));
        assertFalse(service.expireHold(id));
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class,
                () -> service.retryPayment(b, placed.order().orderId(), "127.0.0.1")));
    }

    // ------------------------------------------------------------------ từ chối

    @Test
    @DisplayName("Từ chối: Seller tự mua 403; chưa duyệt hoặc không bán trực tiếp 409; tổng đổi 409; Buyer chưa xác thực 403")
    void rejections() {
        Item item = product(5);
        ApiException own = assertThrows(ApiException.class, () -> place(item.sellerId(), item, 1, "COD"));
        assertStatus(HttpStatus.FORBIDDEN, own); // tài khoản chỉ có role SELLER cũng không phải Buyer hợp lệ

        long sellerBuyer = item.sellerId();
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = 'BUYER'",
                sellerBuyer);
        ApiException ownWithBuyerRole = assertThrows(ApiException.class, () -> place(sellerBuyer, item, 1, "COD"));
        assertStatus(HttpStatus.FORBIDDEN, ownWithBuyerRole);
        assertEquals(DirectOrderService.MSG_OWN_PRODUCT, ownWithBuyerRole.getMessage());

        long b = buyer();
        for (Item notForSale : List.of(product(1, "PENDING_REVIEW", "DIRECT_SALE"), product(1, "APPROVED", "CONSIGNMENT"))) {
            ApiException ex = assertThrows(ApiException.class, () -> place(b, notForSale, 1, "COD"));
            assertStatus(HttpStatus.CONFLICT, ex);
            assertEquals(DirectOrderService.MSG_NOT_FOR_SALE, ex.getMessage());
        }

        DirectOrderRequest wrongTotal = new DirectOrderRequest(item.publicId(), 1, ADDRESS, "COD", new BigDecimal("1"));
        ApiException total = assertThrows(ApiException.class, () -> service.place(b, UUID.randomUUID(), wrongTotal, "127.0.0.1"));
        assertStatus(HttpStatus.CONFLICT, total);
        assertEquals(DirectOrderService.MSG_TOTAL_CHANGED, total.getMessage());

        long unverified = user("BUYER", false);
        assertStatus(HttpStatus.FORBIDDEN, assertThrows(ApiException.class, () -> place(unverified, item, 1, "COD")));
        assertStatus(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () -> place(b, item, 1, "PAYPAL")));
        assertEquals(0, reserved(item));
    }

    @Test
    void lateSuccessAfterExpiryIsRecordedOnceWithoutTakingStockBack() {
        Item item = product(1);
        long payer = buyer();
        var placed = place(payer, item, 1, "VNPAY");
        long id = orderId(placed);
        String ref = reference(placed.paymentUrl());
        jdbc.update("update commerce.orders set payment_deadline=now()-interval '1 minute' where order_id=?", id);
        assertTrue(service.expireHold(id));
        place(buyer(), item, 1, "COD"); // released unit now belongs to another order
        var paid = ipn(ref, new BigDecimal("130000"), true, "14001901");
        assertEquals("02", service.ipn(paid).get("RspCode"));
        assertEquals("02", service.ipn(paid).get("RspCode"));
        assertEquals("LATE_SUCCESS", jdbc.queryForObject("select state from commerce.direct_payment_attempt where reference=?", String.class, ref));
        assertEquals("14001901", jdbc.queryForObject("select gateway_transaction from commerce.direct_payment_attempt where reference=?", String.class, ref));
        assertEquals(1, jdbc.queryForObject("select count(*) from commerce.payment_transaction where gateway_txn_ref='14001901' and txn_type='VNPAY_IPN_LATE'", Integer.class));
        assertEquals("EXPIRED", order(id).get("order_status"));
        assertEquals("UNPAID", order(id).get("payment_status"));
        assertEquals(1, reserved(item));
        assertWalletRefundedOnce(payer, new BigDecimal("130000"));
    }

    /** VNPAY trả thành công muộn / lặp: hoàn đúng một lần khoản đó vào Ví Luna Cyana của người mua. */
    private void assertWalletRefundedOnce(long buyer, BigDecimal amount) {
        assertEquals(0, amount.compareTo(jdbc.queryForObject("select balance from commerce.wallet where user_id=?", BigDecimal.class, buyer)));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id=t.wallet_id
                where w.user_id=? and t.transaction_type='REFUND' and t.amount=?""", Integer.class, buyer, amount));
    }

    @Test
    void secondSuccessfulLinkIsRecordedWithoutReplacingTheFirstPayment() {
        Item item = product(1);
        long buyer = buyer();
        var first = place(buyer, item, 1, "VNPAY");
        var retry = service.retryPayment(buyer, first.order().orderId(), "127.0.0.1");
        assertEquals("00", service.ipn(ipn(reference(first.paymentUrl()), new BigDecimal("130000"), true, "14001902")).get("RspCode"));
        var extra = ipn(reference(retry.paymentUrl()), new BigDecimal("130000"), true, "14001903");
        assertEquals("02", service.ipn(extra).get("RspCode"));
        assertEquals("02", service.ipn(extra).get("RspCode"));
        long id = orderId(first);
        assertEquals("PAID", order(id).get("payment_status"));
        assertEquals(1, jdbc.queryForObject("select count(*) from commerce.direct_payment_attempt where order_id=? and state='SUCCESS'", Integer.class, id));
        assertEquals(1, jdbc.queryForObject("select count(*) from commerce.direct_payment_attempt where order_id=? and state='LATE_SUCCESS'", Integer.class, id));
        assertEquals(2, jdbc.queryForObject("select count(*) from commerce.payment_transaction t join commerce.payment p on p.payment_id=t.payment_id where p.order_id=?", Integer.class, id));
        assertEquals(1, reserved(item));
        assertWalletRefundedOnce(buyer, new BigDecimal("130000"));
    }

    @Test
    void unresolvedQueryResultsKeepStockDuringGrace() {
        Item item = product(1);
        var placed = place(buyer(), item, 1, "VNPAY");
        long id = orderId(placed);
        jdbc.update("update commerce.orders set payment_deadline=now()-interval '1 second' where order_id=?", id);
        var gateway = org.mockito.Mockito.mock(VnpayGateway.class);
        when(gateway.enabled()).thenReturn(true);
        var expiry = new DirectOrderService(repository, orderReads, ghn, gateway, 15, 10,
                new BigDecimal("0.06"), new BigDecimal("3000"));
        var tx = new org.springframework.transaction.support.TransactionTemplate(
                new org.springframework.jdbc.datasource.DataSourceTransactionManager(jdbc.getDataSource()));
        for (var result : List.of(
                Map.of("vnp_TxnRef", reference(placed.paymentUrl()), "vnp_Amount", "13000000", "vnp_ResponseCode", "00", "vnp_TransactionStatus", "01"),
                Map.of("vnp_TxnRef", reference(placed.paymentUrl()), "vnp_Amount", "1", "vnp_ResponseCode", "00", "vnp_TransactionStatus", "00"),
                Map.of("vnp_TxnRef", reference(placed.paymentUrl()), "vnp_Amount", "13000000", "vnp_ResponseCode", "00", "vnp_TransactionStatus", "00"))) {
            when(gateway.query(anyString(), anyString())).thenReturn(result);
            boolean released = tx.execute(status -> expiry.expireHold(id));
            assertFalse(released, "Do not release stock for an unresolved/rejected QueryDR result during grace");
            assertEquals(1, reserved(item));
            assertEquals("PAYMENT_PENDING", order(id).get("order_status"));
        }
        jdbc.update("update commerce.orders set payment_deadline=now()-interval '11 minutes' where order_id=?", id);
        boolean released = tx.execute(status -> expiry.expireHold(id));
        assertTrue(released);
        assertEquals(0, reserved(item));
    }

    // ------------------------------------------------------------------ v0.8.2: Ví Luna Cyana, đơn VNPAY đang giữ hàng

    private void wallet(long user, String balance) {
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, ?, 0)", user, new BigDecimal(balance));
    }

    private BigDecimal balance(long user) {
        return jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, user);
    }

    @Test
    @DisplayName("v0.8.2: trả bằng Ví Luna Cyana trừ số dư ngay, đơn chờ Seller xác nhận, payment PAID; Seller từ chối thì hoàn về ví")
    void walletOrderPaysImmediatelyAndRefundsToWallet() {
        Item item = product(2);
        long b = buyer();
        wallet(b, "200000");

        DirectOrderPlacedResponse placed = place(b, item, 1, "WALLET");

        long id = orderId(placed);
        Map<String, Object> row = order(id);
        assertEquals("PENDING_CONFIRMATION", row.get("order_status"));
        assertEquals("PAID", row.get("payment_status"));
        assertEquals("NEXUS_WALLET", row.get("payment_method_code"));
        assertNull(placed.paymentUrl());
        assertEquals(1, reserved(item));
        assertEquals(0, new BigDecimal("70000").compareTo(balance(b)), "200.000 - (100.000 + ship 30.000)");
        assertEquals(0, new BigDecimal("130000").compareTo(jdbc.queryForObject("""
                select t.amount from commerce.wallet_transaction t join commerce.payment p on p.payment_id = t.payment_id
                where p.order_id = ? and t.transaction_type = 'PAYMENT'""", BigDecimal.class, id)));

        lifecycle.reject(item.sellerId(), placed.order().orderId(), "Hết hàng thật");

        assertEquals("CANCELLED", order(id).get("order_status"));
        assertEquals("REFUNDED", order(id).get("payment_status"));
        assertEquals(0, new BigDecimal("200000").compareTo(balance(b)), "hoàn đủ 130.000 về ví");
        assertEquals(0, reserved(item));
    }

    @Test
    @DisplayName("v0.8.2: ví không đủ tiền thì 402, không giữ hàng, không trừ ví")
    void walletInsufficientBalance() {
        Item item = product(1);
        long b = buyer();
        wallet(b, "129999");

        ApiException ex = assertThrows(ApiException.class, () -> place(b, item, 1, "WALLET"));

        assertStatus(HttpStatus.PAYMENT_REQUIRED, ex);
        assertEquals(0, reserved(item));
        assertEquals(0, new BigDecimal("129999").compareTo(balance(b)));
    }

    @Test
    @DisplayName("v0.8.2: hết hàng vì chính Buyer đang có đơn VNPAY chờ thanh toán → 409 PENDING_VNPAY_HOLD; Buyer khác chỉ thấy hết hàng")
    void ownPendingVnpayHoldIsReported() {
        Item item = product(1);
        long b = buyer();
        DirectOrderPlacedResponse pending = place(b, item, 1, "VNPAY");

        ApiException own = assertThrows(ApiException.class, () -> place(b, item, 1, "COD"));
        assertStatus(HttpStatus.CONFLICT, own);
        CodedApiException coded = assertInstanceOf(CodedApiException.class, own);
        assertEquals(DirectOrderService.CODE_PENDING_HOLD, coded.getCode());
        assertEquals(pending.order().orderId(), coded.getDetails().get("order_id"));
        assertNotNull(coded.getDetails().get("hold_expires_at"));

        ApiException other = assertThrows(ApiException.class, () -> place(buyer(), item, 1, "COD"));
        assertStatus(HttpStatus.CONFLICT, other);
        assertFalse(other instanceof CodedApiException, "Buyer khác không được biết đơn của người khác");
    }

    @Test
    @DisplayName("v0.8.2: Buyer huỷ đơn VNPAY đang chờ thì hàng về kho ngay và đặt lại bằng COD được; đơn đã huỷ không huỷ lần hai")
    void buyerCancelsPendingVnpayThenPlacesCod() {
        Item item = product(1);
        long b = buyer();
        DirectOrderPlacedResponse pending = place(b, item, 1, "VNPAY");
        assertEquals(1, reserved(item));

        assertThrows(ApiException.class, () -> service.cancelPendingPayment(buyer(), pending.order().orderId()), "không phải đơn của mình");
        Map<String, Object> result = service.cancelPendingPayment(b, pending.order().orderId());

        assertEquals("CANCELLED", result.get("status"));
        assertEquals("CANCELLED", order(orderId(pending)).get("order_status"));
        assertEquals(0, reserved(item));
        assertStatus(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> service.cancelPendingPayment(b, pending.order().orderId())));

        DirectOrderPlacedResponse cod = place(b, item, 1, "COD");
        assertEquals("PENDING_CONFIRMATION", order(orderId(cod)).get("order_status"));
        assertEquals(1, reserved(item));
    }
}
