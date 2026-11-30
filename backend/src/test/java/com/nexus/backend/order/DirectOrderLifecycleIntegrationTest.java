package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.order.dto.request.DirectOrderQuoteRequest;
import com.nexus.backend.order.dto.request.DirectOrderRequest;
import com.nexus.backend.order.service.DirectOrderLifecycleService;
import com.nexus.backend.order.service.DirectOrderService;
import com.nexus.backend.payment.dto.CheckoutModels.Address;
import com.nexus.backend.payment.service.GhnService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

/**
 * Vòng đời đơn Mua trên sàn v0.8 (mục 4.3-4.5; AT-29..33, AT-35, AT-38). Chạy trong transaction của test và rollback.
 * GHN được mock; mốc thời gian giả lập bằng cách lùi orders.order_time.
 */
@SpringBootTest(properties = {"app.order.direct-sale.expiry-interval-ms=3600000", "app.auction.close-interval-ms=3600000"})
@Transactional
class DirectOrderLifecycleIntegrationTest {

    private static final BigDecimal PRICE = new BigDecimal("300000.00");
    private static final BigDecimal SHIPPING = new BigDecimal("30000.00");
    private static final Address ADDRESS = new Address("Nguyen Van A", "0901234567", "1 Le Loi", "Ho Chi Minh", "Quan 1", "Ben Nghe");

    @Autowired DirectOrderService orders;
    @Autowired DirectOrderLifecycleService lifecycle;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean GhnService ghn;

    long buyer;
    long seller;
    long product;

    @BeforeEach
    void data() {
        when(ghn.quoteFee(anyLong(), anyString(), any(), anyInt(), any(), anyLong())).thenReturn(SHIPPING);
        when(ghn.createDirectWaybill(anyLong(), any(), anyLong(), anyString(), any(), anyInt(), anyLong(), any()))
                .thenReturn(new GhnService.Waybill("GHNTEST001", false));
        for (String role : List.of("BUYER", "SELLER")) {
            jdbc.update("insert into identity.role (role_name) values (?) on conflict (role_name) do nothing", role);
        }
        buyer = user("BUYER");
        seller = user("SELLER");
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        long warehouse = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values (?, 'Test') returning warehouse_id",
                Long.class, "lc-" + UUID.randomUUID());
        product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                values (?, ?, ?, 'ACTIVE', 'APPROVED', 'DIRECT_SALE') returning product_id""", Long.class, category, "lc-" + UUID.randomUUID(), PRICE);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 5)", seller, warehouse, product);
        // Vận đơn tạo theo mọi dòng hàng của đơn, mỗi kho một vận đơn (đơn ở đây một kho)
        when(ghn.createDirectWaybills(anyLong(), any(), org.mockito.ArgumentMatchers.anyList(), any()))
                .thenAnswer(inv -> List.of(new GhnService.ParcelWaybill(warehouse, "GHNTEST001", false, inv.getArgument(3), null)));
    }

    private long user(String role) {
        String name = "zq-lc-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        return id;
    }

    /** Đặt đơn COD 1 sản phẩm, trả mã đơn công khai */
    private String placeCod() {
        BigDecimal debt = orders.quote(buyer, new DirectOrderQuoteRequest(PublicId.format(PublicId.PRODUCT, product), 1, ADDRESS)).outstandingDebt();
        var placed = orders.place(buyer, UUID.randomUUID(),
                new DirectOrderRequest(PublicId.format(PublicId.PRODUCT, product), 1, ADDRESS, "COD", PRICE.add(SHIPPING).add(debt)), "127.0.0.1");
        return placed.order().orderId();
    }

    private long id(String publicId) {
        return PublicId.parse("ORD", publicId);
    }

    private void hoursAgo(String order, int hours) {
        jdbc.update("update commerce.orders set order_time = now() - ? * interval '1 hour' where order_id = ?", hours, id(order));
    }

    private String status(String order) {
        return jdbc.queryForObject("select order_status from commerce.orders where order_id = ?", String.class, id(order));
    }

    private int reserved() {
        return jdbc.queryForObject("select reserved_quantity from catalog.inventory where product_id = ?", Integer.class, product);
    }

    private int total() {
        return jdbc.queryForObject("select total_quantity from catalog.inventory where product_id = ?", Integer.class, product);
    }

    private BigDecimal score(long user, String role) {
        return jdbc.queryForObject("select score from identity.reputation_score where user_id = ? and role = ?", BigDecimal.class, user, role);
    }

    @Test
    void happyPathConfirmWaybillPickupDeliverComplete() {
        String o = placeCod();
        assertEquals("PENDING_CONFIRMATION", status(o));
        assertEquals(1, reserved());
        lifecycle.confirm(seller, o);
        Map<String, Object> afterWaybill = lifecycle.createWaybill(seller, o);
        assertEquals("GHNTEST001", afterWaybill.get("waybill_code"));
        // GHN lấy hàng: trừ hẳn tồn kho (BR-INV-09)
        lifecycle.ghnEvent(1L, o, "PICKED_UP", null);
        assertEquals("SHIPPING", status(o));
        assertEquals(0, reserved());
        assertEquals(4, total());
        // Seller không huỷ được sau khi GHN lấy hàng (AT-30)
        assertThrows(ApiException.class, () -> lifecycle.cancelBySeller(seller, o, null));
        lifecycle.ghnEvent(1L, o, "DELIVERED", null);
        assertEquals("DELIVERED", status(o));
        assertFalse(lifecycle.dueCompletion().contains(id(o))); // chưa đủ 7 ngày
        jdbc.update("update logistics.shipment set delivered_at = now() - interval '8 days' where order_id = ?", id(o));
        assertTrue(lifecycle.dueCompletion().contains(id(o)));
        assertTrue(lifecycle.complete(id(o)));
        assertEquals("COMPLETED", status(o));
        // COD tự xác nhận/giao không có nghĩa là đã thanh toán (AT-29)
        assertEquals("UNPAID", jdbc.queryForObject("select payment_status from commerce.orders where order_id = ?", String.class, id(o)));
    }

    @Test
    void autoConfirmAfterOneHour() {
        String o = placeCod();
        assertFalse(lifecycle.autoConfirm(id(o)));
        hoursAgo(o, 2);
        assertTrue(lifecycle.dueAutoConfirm().contains(id(o)));
        assertTrue(lifecycle.autoConfirm(id(o)));
        assertEquals("CONFIRMED", status(o));
        assertEquals("AUTO", jdbc.queryForObject("select confirmed_by from commerce.orders where order_id = ?", String.class, id(o)));
        // Quá 1 giờ thì không còn từ chối được
        assertThrows(ApiException.class, () -> lifecycle.reject(seller, o, null));
    }

    @Test
    void rejectWithinHourReleasesStockOnceWithoutPenaltyAndFeeIsZero() {
        String o = placeCod();
        lifecycle.reject(seller, o, null);
        assertEquals("CANCELLED", status(o));
        assertEquals(0, reserved());
        assertEquals(0, new BigDecimal("100").compareTo(score(seller, "SELLER")));
        assertEquals(0, BigDecimal.ZERO.compareTo(jdbc.queryForObject("select platform_fee from commerce.orders where order_id = ?",
                BigDecimal.class, id(o)))); // AT-35
        // Không huỷ lần hai, không cộng tồn kho lần hai
        assertThrows(ApiException.class, () -> lifecycle.cancelBySeller(seller, o, null));
        assertEquals(0, reserved());
    }

    @Test
    void sellerCancelPenaltyByHour() {
        // AT-30: giờ 20, GHN chưa lấy hàng: không phạt
        String at20 = placeCod();
        lifecycle.confirm(seller, at20);
        hoursAgo(at20, 20);
        lifecycle.cancelBySeller(seller, at20, null);
        assertEquals(0, new BigDecimal("100").compareTo(score(seller, "SELLER")));
        // AT-31: giờ 36 không lý do: trừ 10
        String at36 = placeCod();
        hoursAgo(at36, 36);
        lifecycle.autoConfirm(id(at36));
        lifecycle.cancelBySeller(seller, at36, " ");
        assertEquals(0, new BigDecimal("90").compareTo(score(seller, "SELLER")));
        // Giờ 36 có lý do bất khả kháng: chưa trừ, chờ Support xác minh
        String reasoned = placeCod();
        hoursAgo(reasoned, 36);
        lifecycle.autoConfirm(id(reasoned));
        lifecycle.cancelBySeller(seller, reasoned, "Flood at the warehouse");
        assertEquals(0, new BigDecimal("90").compareTo(score(seller, "SELLER")));
        assertEquals("PENDING_REVIEW", jdbc.queryForObject("select cancel_penalty_status from commerce.orders where order_id = ?",
                String.class, id(reasoned)));
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.staff_task where task_type = 'ORDER_CANCEL_REVIEW' and ref_id = ?",
                Integer.class, id(reasoned)));
        // Sau 48 giờ: hết quyền huỷ
        String late = placeCod();
        hoursAgo(late, 50);
        lifecycle.autoConfirm(id(late));
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> lifecycle.cancelBySeller(seller, late, null)).getStatus());
    }

    @Test
    void noWaybillWarnsAt48AndAutoCancelsAt72WithTwentyPointPenalty() {
        String o = placeCod();
        hoursAgo(o, 49);
        lifecycle.autoConfirm(id(o));
        assertTrue(lifecycle.warnNoWaybill(id(o)));
        assertFalse(lifecycle.warnNoWaybill(id(o))); // cảnh báo một lần
        assertEquals(Boolean.TRUE, lifecycle.actionsForSeller(seller, o).get("waybill_warning"));
        hoursAgo(o, 73);
        assertTrue(lifecycle.autoCancelNoWaybill(id(o)));
        assertEquals("CANCELLED", status(o));
        assertEquals(0, reserved());
        assertEquals(0, new BigDecimal("80").compareTo(score(seller, "SELLER"))); // AT-32
    }

    @Test
    void ghnNotPickingUpAfterFourDaysGoesToOperationsWithoutPenalty() {
        String o = placeCod();
        lifecycle.createWaybill(seller, o);
        jdbc.update("update commerce.orders set waybill_created_at = now() - interval '5 days' where order_id = ?", id(o));
        assertTrue(lifecycle.flagPickupDelay(id(o)));
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.staff_task where task_type = 'ORDER_PICKUP_DELAY' and ref_id = ?",
                Integer.class, id(o)));
        // Có vận đơn nên không bị tự huỷ ở mốc 72 giờ, không trừ điểm (AT-33)
        hoursAgo(o, 100);
        assertFalse(lifecycle.autoCancelNoWaybill(id(o)));
        assertEquals(0, new BigDecimal("100").compareTo(score(seller, "SELLER")));
    }

    @Test
    void buyerCancelRequestApprovedBySellerCancelsWithoutPenalty() {
        String o = placeCod();
        lifecycle.confirm(seller, o);
        lifecycle.requestCancel(buyer, o, "Changed my mind");
        assertTrue(((List<?>) lifecycle.actionsForSeller(seller, o).get("available_actions")).contains("RESPOND_CANCEL_REQUEST"));
        lifecycle.respondCancelRequest(seller, o, true, null);
        assertEquals("CANCELLED", status(o));
        assertEquals("BUYER", jdbc.queryForObject("select cancelled_by from commerce.orders where order_id = ?", String.class, id(o)));
        assertEquals(0, reserved());
        assertEquals(0, new BigDecimal("100").compareTo(score(seller, "SELLER")));
        assertEquals(0, new BigDecimal("100").compareTo(score(buyer, "BUYER")));
    }

    @Test
    void codRefusalPenalisesBuyerAndCarriesReturnShippingAsDebtIntoTheNextOrder() {
        String o = placeCod();
        lifecycle.createWaybill(seller, o);
        lifecycle.ghnEvent(1L, o, "PICKED_UP", null);
        lifecycle.ghnEvent(1L, o, "BUYER_REFUSED", null);
        assertEquals("RETURNING", status(o));
        assertEquals(0, new BigDecimal("90").compareTo(score(buyer, "BUYER"))); // AT-38
        assertEquals(0, SHIPPING.compareTo(jdbc.queryForObject("select amount from commerce.buyer_debt where order_id = ?", BigDecimal.class, id(o))));
        lifecycle.ghnEvent(1L, o, "RETURNED_TO_SELLER", null);
        assertEquals("RETURNED", status(o));
        // Lần mua sau: tổng có cộng nợ phí ship hoàn
        var quote = orders.quote(buyer, new DirectOrderQuoteRequest(PublicId.format(PublicId.PRODUCT, product), 1, ADDRESS));
        assertEquals(0, SHIPPING.compareTo(quote.outstandingDebt()));
        assertEquals(0, PRICE.add(SHIPPING).add(SHIPPING).compareTo(quote.totalAmount()));
        String next = placeCod();
        assertEquals(0, SHIPPING.compareTo(jdbc.queryForObject("select debt_collected from commerce.orders where order_id = ?",
                BigDecimal.class, id(next))));
    }

    @Test
    void prepaidOrderCancelledBySellerIsRefundedInFull() {
        String o = placeCod();
        // Giả lập đơn đã trả trước qua VNPAY
        jdbc.update("update commerce.orders set payment_status = 'PAID', payment_method_code = 'VNPAY' where order_id = ?", id(o));
        jdbc.update("update commerce.payment set status = 'SUCCESS' where order_id = ?", id(o));
        lifecycle.reject(seller, o, "Out of stock");
        assertEquals("REFUNDED", jdbc.queryForObject("select payment_status from commerce.orders where order_id = ?", String.class, id(o)));
        assertEquals(0, PRICE.add(SHIPPING).compareTo(jdbc.queryForObject("""
                select r.amount from commerce.refund r join commerce.payment p on p.payment_id = r.payment_id where p.order_id = ?""",
                BigDecimal.class, id(o))));
        assertEquals(0, PRICE.add(SHIPPING).compareTo(jdbc.queryForObject(
                "select balance from commerce.wallet where user_id = ?", BigDecimal.class, buyer)));
        assertEquals(1L, jdbc.queryForObject("""
                select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id=t.wallet_id
                where w.user_id = ? and t.transaction_type='REFUND'""", Long.class, buyer));
        assertThrows(ApiException.class, () -> lifecycle.reject(seller, o, "retry"));
        assertEquals(0, PRICE.add(SHIPPING).compareTo(jdbc.queryForObject(
                "select balance from commerce.wallet where user_id = ?", BigDecimal.class, buyer)));
    }

    private long staffHolding(String taskType, String order) {
        long staff = user("STAFF");
        jdbc.update("""
                update ops.staff_task set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = now()
                where task_type = ? and ref_id = ? and status = 'OPEN'""", staff, taskType, id(order));
        return staff;
    }

    @Test
    void cannotMarkRefundedWhenPaidOrderHasNoSuccessfulPayment() {
        String o = placeCod();
        jdbc.update("update commerce.orders set payment_status='PAID', payment_method_code='VNPAY' where order_id=?", id(o));
        assertThrows(ApiException.class, () -> lifecycle.reject(seller, o, "Missing payment data"));
        assertEquals("PAID", jdbc.queryForObject("select payment_status from commerce.orders where order_id=?", String.class, id(o)));
    }

    @Test
    void supportDecidesForceMajeureClaim() {
        String waived = placeCod();
        hoursAgo(waived, 30);
        lifecycle.autoConfirm(id(waived));
        lifecycle.cancelBySeller(seller, waived, "Hospitalised");
        long support = staffHolding("ORDER_CANCEL_REVIEW", waived);
        lifecycle.decideCancelPenalty(support, waived, true, "Hospital record verified");
        assertEquals(0, new BigDecimal("100").compareTo(score(seller, "SELLER")));

        String applied = placeCod();
        hoursAgo(applied, 30);
        lifecycle.autoConfirm(id(applied));
        lifecycle.cancelBySeller(seller, applied, "Busy");
        long support2 = staffHolding("ORDER_CANCEL_REVIEW", applied);
        lifecycle.decideCancelPenalty(support2, applied, false, "Not force majeure");
        assertEquals(0, new BigDecimal("90").compareTo(score(seller, "SELLER")));
        // Không quyết định lần hai
        assertThrows(ApiException.class, () -> lifecycle.decideCancelPenalty(support2, applied, true, "again"));
    }

    @Test
    void operationsCancelsWhenGhnNeverPicksUp() {
        String o = placeCod();
        lifecycle.createWaybill(seller, o);
        jdbc.update("update commerce.orders set waybill_created_at = now() - interval '5 days' where order_id = ?", id(o));
        lifecycle.flagPickupDelay(id(o));
        long ops = staffHolding("ORDER_PICKUP_DELAY", o);
        lifecycle.cancelForPickupDelay(ops, o, "GHN missed pickup 3 times");
        assertEquals("CANCELLED", status(o));
        assertEquals(0, reserved());
        assertEquals(0, new BigDecimal("100").compareTo(score(seller, "SELLER")));
    }

    @Autowired org.springframework.web.context.WebApplicationContext context;
    @Autowired @org.springframework.beans.factory.annotation.Qualifier("springSecurityFilterChain") jakarta.servlet.Filter security;
    @Autowired com.nexus.backend.common.security.JwtService jwt;

    private jakarta.servlet.http.Cookie cookie(long user, String role) {
        return new jakarta.servlet.http.Cookie(com.nexus.backend.common.security.AuthCookieFactory.ACCESS_COOKIE,
                jwt.createAccessToken(user, List.of(role), List.of()));
    }

    @Test
    void endpointsAreWiredAndRoleChecked() throws Exception {
        String o = placeCod();
        var mvc = org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/seller/orders/" + o + "/lifecycle")
                        .cookie(cookie(seller, "SELLER")))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.available_actions[0]").value("CONFIRM"));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/seller/orders/" + o + "/confirm")
                        .cookie(cookie(buyer, "BUYER")))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/orders/" + o + "/lifecycle")
                        .cookie(cookie(buyer, "BUYER")))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.available_actions[0]").value("REQUEST_CANCEL"));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/staff/orders/" + o + "/ghn-events")
                        .cookie(cookie(seller, "SELLER")).contentType("application/json").content("{\"event\":\"PICKED_UP\"}"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
    }

    @Test
    void cannotTouchOtherSellersOrders() {
        String o = placeCod();
        long other = user("SELLER");
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> lifecycle.confirm(other, o)).getStatus());
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> lifecycle.requestCancel(other, o, null)).getStatus());
    }
}
