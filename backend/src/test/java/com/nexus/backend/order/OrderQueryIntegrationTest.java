package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.dto.response.OrderResponse;
import com.nexus.backend.order.service.OrderService;
import com.nexus.backend.payment.repository.CheckoutRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * Module đơn hàng trên PostgreSQL thật (đã chạy Flyway tới V34). Chỉ chạy khi có ORDER_TEST_DB_URL trỏ tới DB dùng thử.
 * Mỗi test chạy trong transaction và rollback, không để lại dữ liệu.
 */
@EnabledIfEnvironmentVariable(named = "ORDER_TEST_DB_URL", matches = ".+")
@SpringBootTest(properties = {
        "spring.datasource.url=${ORDER_TEST_DB_URL}",
        "app.cart.cleanup-initial-delay-ms=3600000", "app.cart.cleanup-interval-ms=3600000",
        "VNPAY_TMN_CODE=QA_ORDER", "VNPAY_HASH_SECRET=qa-only-order-test-signing-key",
        "VNPAY_RETURN_URL=http://127.0.0.1/qa-return", "VNPAY_QUERY_URL=http://127.0.0.1:1/disabled"
})
@org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
@Transactional
class OrderQueryIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired OrderService orders;
    @Autowired CheckoutRepository checkout;
    @Autowired com.nexus.backend.payment.service.CheckoutService checkoutService;
    @Autowired org.springframework.test.web.servlet.MockMvc mvc;
    @Autowired com.nexus.backend.common.security.JwtService jwt;

    long buyerA, buyerB, sellerX, sellerY;
    /** Đơn của buyerA bán bởi sellerX: phiên thắng đã trả bằng ví, và phiên chốt Mua ngay trả COD đã xác nhận. */
    long auctionOrder, buyNowOrder;
    /** Đơn của buyerB bán bởi sellerY. */
    long otherOrder;

    @BeforeEach
    void fixtures() {
        buyerA = user("BUYER"); buyerB = user("BUYER"); sellerX = user("SELLER"); sellerY = user("SELLER");
        long warehouse = jdbc.queryForObject("insert into catalog.warehouse(warehouse_name,warehouse_address) values ('Order QA','QA') returning warehouse_id", Long.class);
        long watch = product("Dong ho Seiko Order QA");
        long lamp = product("Den ban Order QA");
        long vase = product("Binh gom Order QA");
        long invWatch = inventory(sellerX, warehouse, watch);
        long invLamp = inventory(sellerX, warehouse, lamp);
        long invVase = inventory(sellerY, warehouse, vase);
        long aWatch = auction(watch, buyerA, false);
        long aLamp = auction(lamp, buyerA, true);
        long aVase = auction(vase, buyerB, false);

        auctionOrder = order(buyerA, sellerX, "PAID", "PAID", "AUCTION", "NEXUS_WALLET");
        item(auctionOrder, watch, invWatch, aWatch, "1500000");
        buyNowOrder = order(buyerA, sellerX, "CONFIRMED", "UNPAID", "BUY_NOW", "COD"); // COD: đã xác nhận nhưng chưa trả tiền
        item(buyNowOrder, lamp, invLamp, aLamp, "800000");
        otherOrder = order(buyerB, sellerY, "PAID", "PAID", "AUCTION", "NEXUS_WALLET");
        item(otherOrder, vase, invVase, aVase, "300000");
    }

    private Set<String> ids(List<OrderResponse> list) {
        return list.stream().map(OrderResponse::orderId).collect(Collectors.toSet());
    }
    private String pid(long id) { return PublicId.format("ORD", id); }

    @Test
    @DisplayName("AC-01, AC-02: phiên thắng và Mua ngay đều hiện cho Buyer và Seller, cùng cấu trúc")
    void auctionAndBuyNowOrdersAppearForBuyerAndSeller() {
        var buyer = orders.buyerOrders(buyerA, null, null, null, 1, 10);
        var seller = orders.sellerOrders(sellerX, null, null, null, 1, 10);
        assertEquals(Set.of(pid(auctionOrder), pid(buyNowOrder)), ids(buyer.items()));
        assertEquals(ids(buyer.items()), ids(seller.items()));
        assertEquals(2, buyer.total());
        OrderResponse bought = buyer.items().stream().filter(o -> o.orderId().equals(pid(buyNowOrder))).findFirst().orElseThrow();
        assertEquals("BUY_NOW", bought.sourceType());
        assertEquals("BUY_NOW", bought.items().get(0).sourceType());
        assertEquals(PublicId.format(PublicId.USER, sellerX), bought.sellerId());
        OrderResponse won = buyer.items().stream().filter(o -> o.orderId().equals(pid(auctionOrder))).findFirst().orElseThrow();
        assertEquals("AUCTION", won.sourceType());
        assertEquals(1, won.items().size());
        assertEquals(0, new BigDecimal("1500000").compareTo(won.items().get(0).lineTotal()));
    }

    @Test
    @DisplayName("AC-03: COD đã xác nhận mà payment_status vẫn UNPAID; hai trường riêng và lọc độc lập")
    void orderStatusAndPaymentStatusAreSeparateColumns() {
        OrderResponse cod = orders.buyerOrder(buyerA, pid(buyNowOrder));
        assertEquals("CONFIRMED", cod.orderStatus());
        assertEquals("UNPAID", cod.paymentStatus());
        assertEquals(Set.of(pid(buyNowOrder)), ids(orders.buyerOrders(buyerA, "CONFIRMED", "UNPAID", null, 1, 10).items()));
        assertEquals(Set.of(), ids(orders.buyerOrders(buyerA, "CONFIRMED", "PAID", null, 1, 10).items()));
        assertEquals(Set.of(pid(auctionOrder)), ids(orders.buyerOrders(buyerA, null, "PAID", null, 1, 10).items()));
    }

    @Test
    @DisplayName("AC-04: Buyer chỉ thấy đơn của mình (đơn người khác 404); Seller chỉ thấy đơn bán của mình")
    void ownersOnly() {
        assertEquals(Set.of(pid(otherOrder)), ids(orders.buyerOrders(buyerB, null, null, null, 1, 10).items()));
        assertEquals(Set.of(pid(otherOrder)), ids(orders.sellerOrders(sellerY, null, null, null, 1, 10).items()));
        assertEquals(Set.of(), ids(orders.buyerOrders(sellerX, null, null, null, 1, 10).items())); // Seller không phải Buyer của đơn
        assertEquals(Set.of(), ids(orders.sellerOrders(buyerA, null, null, null, 1, 10).items())); // Buyer không phải Seller của đơn
        assertNotFound(() -> orders.buyerOrder(buyerB, pid(auctionOrder)));
        assertNotFound(() -> orders.sellerOrder(sellerY, pid(auctionOrder)));
        assertNotFound(() -> orders.buyerOrder(sellerX, pid(auctionOrder)));
        assertNotFound(() -> orders.sellerOrder(buyerA, pid(auctionOrder)));
        assertNotFound(() -> orders.buyerOrder(buyerA, pid(otherOrder)));
        assertNotFound(() -> orders.buyerOrder(buyerA, "ORD-999999"));
        assertNotNull(orders.buyerOrder(buyerA, pid(auctionOrder)));
        assertNotNull(orders.sellerOrder(sellerX, pid(auctionOrder)));
    }

    @Test
    @DisplayName("AC-05: địa chỉ giao hàng chỉ ở chi tiết đơn, cho Seller của đơn và chính Buyer; danh sách không có")
    void shippingAddressOnlyInOwnDetail() {
        assertNull(orders.sellerOrders(sellerX, null, null, null, 1, 10).items().get(0).shippingAddress());
        assertNull(orders.buyerOrders(buyerA, null, null, null, 1, 10).items().get(0).shippingAddress());
        assertEquals("Nguoi nhan", orders.sellerOrder(sellerX, pid(auctionOrder)).shippingAddress().receiverName());
        assertEquals("Nguoi nhan", orders.buyerOrder(buyerA, pid(auctionOrder)).shippingAddress().receiverName());
        assertNotFound(() -> orders.sellerOrder(sellerY, pid(auctionOrder))); // Seller khác không thấy địa chỉ
        assertNotFound(() -> orders.buyerOrder(buyerB, pid(auctionOrder)));
    }

    @Test
    @DisplayName("Tìm theo tên sản phẩm (không phân biệt hoa thường, ký tự % _ không là ký tự đại diện) và phân trang page=1")
    void keywordAndPaging() {
        assertEquals(Set.of(pid(auctionOrder)), ids(orders.buyerOrders(buyerA, null, null, "SEIKO", 1, 10).items()));
        assertEquals(Set.of(), ids(orders.buyerOrders(buyerA, null, null, "%", 1, 10).items()));
        assertEquals(Set.of(), ids(orders.buyerOrders(buyerA, null, null, "khong co", 1, 10).items()));
        var first = orders.buyerOrders(buyerA, null, null, null, 1, 1);
        var second = orders.buyerOrders(buyerA, null, null, null, 2, 1);
        assertEquals(2, first.total());
        assertEquals(1, first.items().size());
        assertEquals(1, second.items().size());
        assertTrue(!first.items().get(0).orderId().equals(second.items().get(0).orderId()));
        assertEquals(0, orders.buyerOrders(buyerA, null, null, null, 3, 1).items().size());
    }

    @Test
    @DisplayName("Checkout ghi seller_id, payment_status, nguồn và liên kết checkout cho đơn mới; BUY_NOW chỉ khi mọi phiên chốt bằng Mua ngay")
    void checkoutStampsOrderColumns() {
        UUID checkoutId = UUID.randomUUID();
        jdbc.update("insert into commerce.checkout_session(checkout_id,user_id,idempotency_key,snapshot) values (?,?,?,'{}'::jsonb)",
                checkoutId, buyerA, UUID.randomUUID());
        long fresh = order(buyerA, null, "PAID", "UNPAID", "AUCTION", null);
        checkout.stampOrder(fresh, checkoutId, sellerX, "VNPAY", "PENDING", "BUY_NOW");
        assertEquals("PENDING", text("select payment_status from commerce.orders where order_id=?", fresh));
        assertEquals("VNPAY", text("select payment_method_code from commerce.orders where order_id=?", fresh));
        assertEquals(checkoutId.toString(), text("select checkout_id::text from commerce.orders where order_id=?", fresh));
        assertEquals(sellerX, jdbc.queryForObject("select seller_id from commerce.orders where order_id=?", Long.class, fresh));

        long buyNowAuction = jdbc.queryForObject("select auction_id from commerce.auction_settlement where order_id=?", Long.class, buyNowOrder);
        long timedAuction = jdbc.queryForObject("select auction_id from commerce.auction_settlement where order_id=?", Long.class, auctionOrder);
        assertEquals("BUY_NOW", checkout.orderSource(List.of(buyNowAuction)));
        assertEquals("AUCTION", checkout.orderSource(List.of(timedAuction)));
        assertEquals("AUCTION", checkout.orderSource(List.of(buyNowAuction, timedAuction)));
    }

    @Test
    @DisplayName("Đơn thắng đấu giá thanh toán xong: phiên được đánh dấu settlement_status COMPLETED (Seller thấy Đã thanh toán)")
    void paidAuctionOrderMarksAuctionSettled() {
        long lot = jdbc.queryForObject("select auction_id from commerce.auction_settlement where order_id=?", Long.class, auctionOrder);
        jdbc.update("update auction.auction set settlement_status=null where auction_id=?", lot);
        checkout.markSettled(auctionOrder);
        assertEquals("COMPLETED", text("select settlement_status from auction.auction where auction_id=?", lot));
    }

    // ---------------------------------------------------------------- helpers

    private long mixedOrder() {
        long product = product("Other seller private item");
        long vault = jdbc.queryForObject("insert into catalog.warehouse(warehouse_name,warehouse_address) values ('Other seller vault','QA') returning warehouse_id", Long.class);
        long stock = inventory(sellerY, vault, product);
        long lot = auction(product, buyerA, true);
        checkout.orderItem(buyerA, auctionOrder, product, lot, 0, stock, new BigDecimal("200000"),
                java.util.Map.of("lot_number", Long.toString(lot)), false);
        return stock;
    }

    @Test
    void everySellerCanReadOnlyTheirLinesFromOneCheckout() {
        mixedOrder();
        var second = orders.sellerOrders(sellerY, null, null, "Other seller private item", 1, 10);
        assertEquals(1, second.total());
        assertEquals(1, second.items().getFirst().items().size());
        assertEquals("Other seller private item", second.items().getFirst().items().getFirst().productName());
        var first = orders.sellerOrder(sellerX, pid(auctionOrder));
        assertEquals(1, first.items().size());
        assertEquals("Dong ho Seiko Order QA", first.items().getFirst().productName());
        assertEquals(2, orders.buyerOrder(buyerA, pid(auctionOrder)).items().size());
        assertEquals(0, orders.sellerOrders(sellerX, null, null, "Other seller private item", 1, 10).total());
        assertNotFound(() -> orders.sellerOrder(buyerB, pid(auctionOrder)));
    }

    @Test
    void mixedSellerProjectionDoesNotExposeOrAllocateCheckoutAmounts() {
        mixedOrder();
        var first = orders.sellerOrder(sellerX, pid(auctionOrder));
        assertEquals(0, new BigDecimal("1500000").compareTo(first.subtotalAmount()));
        assertNull(first.totalAmount());
        assertNull(first.discountAmount());
        assertNull(first.shippingFee());
        assertNull(first.tax());
        assertNull(first.depositApplied());
        assertNull(first.platformFee());
        assertNull(first.voucherCode());
        assertEquals(PublicId.format(PublicId.USER, sellerX), first.sellerId());
        assertEquals("SELLER_ITEMS", first.amountsScope());
        assertNotNull(orders.buyerOrder(buyerA, pid(auctionOrder)).totalAmount());
    }

    @Test
    void sellerHttpResponseOmitsGlobalAmountsAndForeignLines() throws Exception {
        mixedOrder();
        var cookie = new jakarta.servlet.http.Cookie(com.nexus.backend.common.security.AuthCookieFactory.ACCESS_COOKIE,
                jwt.createAccessToken(sellerY, List.of("SELLER"), List.of()));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/seller/orders/" + pid(auctionOrder)).cookie(cookie))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.amounts_scope").value("SELLER_ITEMS"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.items.length()").value(1))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.items[0].product_name").value("Other seller private item"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.subtotal_amount").value(200000))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.total_amount").doesNotExist())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.shipping_fee").doesNotExist())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.voucher_code").doesNotExist());
    }

    @Test
    void recordedSellerDoesNotChangeWhenInventoryOwnerChanges() {
        long stock = mixedOrder();
        jdbc.update("update catalog.inventory set user_id=? where inventory_id=?", sellerX, stock);
        var second = orders.sellerOrders(sellerY, null, null, "Other seller private item", 1, 10);
        assertEquals(1, second.total());
        assertEquals(1, second.items().getFirst().items().size());
        assertEquals(1, orders.sellerOrder(sellerX, pid(auctionOrder)).items().size());
    }

    @Test
    void sellerShipmentViewDoesNotIncludeOtherSellersVault() {
        long otherStock = mixedOrder();
        long ownVault = jdbc.queryForObject("select i.warehouse_id from trading.order_product op join catalog.inventory i on i.inventory_id=op.inventory_id where op.order_id=? order by op.order_product_id limit 1", Long.class, auctionOrder);
        long otherVault = jdbc.queryForObject("select warehouse_id from catalog.inventory where inventory_id=?", Long.class, otherStock);
        jdbc.update("insert into logistics.ghn_dispatch(order_id,client_order_code,payload,tracking_number) values (?,? ,jsonb_build_object('warehouseId',?::bigint),'OWN-TRACKING'),(?,?,jsonb_build_object('warehouseId',?::bigint),'OTHER-TRACKING')",
                auctionOrder, "own-" + UUID.randomUUID(), ownVault, auctionOrder, "other-" + UUID.randomUUID(), otherVault);
        var shipments = orders.sellerOrder(sellerX, pid(auctionOrder)).shipments();
        assertEquals(1, shipments.size());
        assertEquals("OWN-TRACKING", shipments.getFirst().trackingNumber());
        assertEquals(2, orders.buyerOrder(buyerA, pid(auctionOrder)).shipments().size());
    }

    @Test
    void checkoutDoesNotAttributeMixedOrderToFirstSeller() {
        long otherStock = mixedOrder();
        long ownStock = jdbc.queryForObject("select inventory_id from trading.order_product where order_id=? order by order_product_id limit 1", Long.class, auctionOrder);
        Long seller = org.springframework.test.util.ReflectionTestUtils.invokeMethod(checkoutService, "sellerOf",
                java.util.Map.of(1L, ownStock, 2L, otherStock));
        assertNull(seller);
    }

    @Test
    void failedPaymentRetainsBuyNowIdentityAfterReservationIsReleased() {
        long lot = jdbc.queryForObject("select auction_id from commerce.auction_settlement where order_id=?", Long.class, buyNowOrder);
        long product = jdbc.queryForObject("select product_id from trading.order_product where order_id=?", Long.class, buyNowOrder);
        long inventory = jdbc.queryForObject("select inventory_id from trading.order_product where order_id=?", Long.class, buyNowOrder);
        jdbc.update("delete from commerce.auction_settlement where order_id=?", buyNowOrder);
        jdbc.update("delete from trading.order_product where order_id=?", buyNowOrder);
        checkout.orderItem(buyerA, buyNowOrder, product, lot, 0, inventory, new BigDecimal("800000"),
                java.util.Map.of("lot_number", Long.toString(lot)), false);
        checkout.releaseInventory(buyNowOrder);
        jdbc.update("update commerce.orders set order_status='FAILED',payment_status='UNPAID' where order_id=?", buyNowOrder);
        var item = orders.buyerOrder(buyerA, pid(buyNowOrder)).items().getFirst();
        assertEquals("BUY_NOW", item.sourceType());
        assertEquals(PublicId.format(PublicId.AUCTION, lot), item.auctionId());
    }

    private void assertNotFound(Runnable call) {
        ApiException e = assertThrows(ApiException.class, call::run);
        assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
    }
    private String text(String sql, Object... args) { return jdbc.queryForObject(sql, String.class, args); }

    private long user(String role) {
        String name = "order-qa-" + UUID.randomUUID();
        long id = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?,'x',?) returning user_id", Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role(role_name) values (?) on conflict(role_name) do nothing", role);
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name=?", id, role);
        return id;
    }
    private long product(String name) {
        return jdbc.queryForObject("insert into catalog.product(category_id,product_name,price,status,review_status,sales_channel) values ((select min(category_id) from catalog.category),?,1000000,'ACTIVE','APPROVED','CONSIGNMENT') returning product_id", Long.class, name);
    }
    private long inventory(long seller, long warehouse, long product) {
        return jdbc.queryForObject("insert into catalog.inventory(user_id,warehouse_id,product_id,total_quantity,reserved_quantity) values (?,?,?,1,1) returning inventory_id", Long.class, seller, warehouse, product);
    }
    private long auction(long product, long winner, boolean buyNow) {
        OffsetDateTime end = OffsetDateTime.now().minusHours(2);
        return jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,bid_increment,start_price,status,winner_id,hammer_price,closed_at,closed_by_buy_now) values (?,?,?,1000,100000,'ENDED',?,1000000,?,?) returning auction_id",
                Long.class, product, end.minusHours(2), end, winner, end, buyNow);
    }
    private long order(long buyer, Long seller, String orderStatus, String paymentStatus, String source, String method) {
        long address = jdbc.queryForObject("insert into identity.user_address(user_id,receiver_name,receiver_phone,province,district,ward,street_detail,address_type,status) values (?,'Nguoi nhan','0900000000','Ho Chi Minh','Quan 10','Phuong 1','1 Duong QA','CHECKOUT_SNAPSHOT','ARCHIVED') returning address_id", Long.class, buyer);
        // order_time tăng dần theo thứ tự tạo để phân trang có kết quả ổn định
        return jdbc.queryForObject("insert into commerce.orders(user_id,address_id,order_status,shipping_fee,tax,subtotal_amount,total_amount,seller_id,payment_status,source_type,payment_method_code,order_time) values (?,?,?,20000,10000,100000,130000,?,?,?,?,clock_timestamp()) returning order_id",
                Long.class, buyer, address, orderStatus, seller, paymentStatus, source, method);
    }
    private void item(long order, long product, long inventory, long auction, String price) {
        jdbc.update("insert into trading.order_product(order_id,product_id,quantity,unit_price,inventory_id) values (?,?,1,?,?)", order, product, new BigDecimal(price), inventory);
        jdbc.update("insert into commerce.auction_settlement(auction_id,product_id,order_id) values (?,?,?)", auction, product, order);
    }
}
