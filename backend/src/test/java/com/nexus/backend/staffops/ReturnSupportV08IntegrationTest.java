package com.nexus.backend.staffops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.staffops.finance.StaffFinanceService;
import com.nexus.backend.staffops.support.ComplaintService;
import com.nexus.backend.task.config.TaskLeaseProperties;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/**
 * Return / Support v0.8 (mục 4.6, 7.2-7.6; AT-36, AT-40). Ví dụ đặc tả: 3 x 300.000đ, phí 57.000đ, trả 1 cái → hoàn phí 18.000đ,
 * phí còn 39.000đ, Seller nhận 561.000đ (trước khi trừ phí gửi trả Seller chịu).
 */
@SpringBootTest
@Transactional
class ReturnSupportV08IntegrationTest {

    @Autowired ComplaintService complaints;
    @Autowired StaffFinanceService finance;
    @Autowired JdbcTemplate jdbc;
    @Autowired OpsJdbc opsJdbc;
    @Autowired OpsTasks opsTasks;
    @Autowired OpsSettings settings;
    @Autowired TransactionTemplate tx;
    @Autowired TaskLeaseProperties taskProperties;
    @Autowired com.nexus.backend.task.service.StaffTaskService staffTasks;
    @Autowired com.nexus.backend.staffops.support.GhnClaimTasks ghnTasks;
    @Autowired com.nexus.backend.staffops.finance.RefundTasks refundTasks;

    long seller;
    long buyer;
    long support;
    long fin;

    @BeforeEach
    void users() {
        for (String role : List.of("BUYER", "SELLER")) {
            jdbc.update("insert into identity.role (role_name) values (?) on conflict (role_name) do nothing", role);
        }
        seller = user("SELLER");
        buyer = user("BUYER");
        support = user("STAFF", "SUPPORT");
        fin = user("STAFF", "FINANCE");
    }

    private long user(String role, String... groups) {
        String name = "zq-rs-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        for (String g : groups) {
            jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, ?)", id, g);
        }
        return id;
    }

    private long product(BigDecimal price) {
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        long wh = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values (?, 'Test') returning warehouse_id",
                Long.class, "rs-" + UUID.randomUUID());
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                values (?, ?, ?, 'ACTIVE', 'APPROVED', 'DIRECT_SALE') returning product_id""", Long.class, category, "rs-" + UUID.randomUUID(), price);
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 10)", seller, wh, product);
        return product;
    }

    /** Đơn đã giao: source DIRECT_SALE (phí 6% + 3.000đ ghi trên đơn) hoặc AUCTION; ship 30.000đ */
    private long deliveredOrder(String source, long product, int qty, BigDecimal unit) {
        long address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, status)
                values (?, 'QA', '0912345678', 'HCM', 'Q1', 'BN', '1 LL', 'HOME', 'ACTIVE') returning address_id""", Long.class, buyer);
        BigDecimal subtotal = unit.multiply(BigDecimal.valueOf(qty));
        BigDecimal fee = "DIRECT_SALE".equals(source) ? subtotal.multiply(new BigDecimal("0.06")).add(new BigDecimal("3000")) : BigDecimal.ZERO;
        long order = jdbc.queryForObject("""
                insert into commerce.orders (user_id, address_id, order_status, shipping_fee, tax, subtotal_amount, total_amount, source_type, platform_fee)
                values (?, ?, 'DELIVERED', 30000, 0, ?, ? + 30000, ?, ?) returning order_id""", Long.class, buyer, address, subtotal, subtotal, source, fee);
        jdbc.update("insert into trading.order_product (order_id, product_id, quantity, unit_price) values (?, ?, ?, ?)", order, product, qty, unit);
        jdbc.update("""
                insert into logistics.shipment (order_id, warehouse_id, carrier_name, shipping_fee, status, delivered_at)
                values (?, (select min(warehouse_id) from catalog.warehouse), 'GHN', 30000, 'DELIVERED', now() - interval '1 day')""", order);
        new StaffWorkGenerator(opsJdbc, opsTasks, settings, tx, taskProperties).payouts();
        return order;
    }

    private List<MultipartFile> evidence() {
        return List.of(new MockMultipartFile("evidence", "e.jpg", "image/jpeg", new byte[]{1, 2, 3}));
    }

    private String complain(long order, long product, String reason, Integer qty) {
        return (String) complaints.create(buyer, "ORD-" + order, "PRD-" + product, null, reason,
                "Sản phẩm nhận được không đúng như mô tả trên trang", true, evidence(), qty).get("complaint_id");
    }

    private void hold(String complaint) {
        long id = Long.parseLong(complaint.replace("CMP-", ""));
        assertEquals(1, jdbc.update("""
                update ops.staff_task set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = now()
                where task_type = 'SUPPORT_REQUEST' and ref_id = ? and status = 'OPEN'""", support, id));
    }

    private Map<String, Object> payout(long order) {
        return jdbc.queryForMap("select * from commerce.payout where order_id = ?", order);
    }

    private String readyRefund() {
        long product = product(new BigDecimal("300000"));
        long order = deliveredOrder("DIRECT_SALE", product, 2, new BigDecimal("300000"));
        String c = complain(order, product, "NOT_AS_DESCRIBED", 1);
        hold(c);
        complaints.accept(support, c, "Đối chiếu mô tả và bằng chứng, chấp nhận trả", null);
        complaints.shipBack(buyer, c, null);
        complaints.sellerReceived(seller, c, true, null);
        return c;
    }

    private void holdRefund(String c) {
        long id = Long.parseLong(c.replace("CMP-", ""));
        jdbc.update("""
                insert into ops.staff_task(task_type, queue, ref_type, ref_id, status, assignee_id, claimed_at)
                select 'REFUND_APPROVAL', 'FINANCE', 'COMPLAINT', ?, 'IN_PROGRESS', ?, now()
                where not exists(select 1 from ops.staff_task where task_type = 'REFUND_APPROVAL'
                    and ref_type = 'COMPLAINT' and ref_id = ? and status in ('OPEN','IN_PROGRESS'))""", id, fin, id);
        jdbc.update("update ops.staff_task set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = now()"
                + " where task_type = 'REFUND_APPROVAL' and ref_type = 'COMPLAINT' and ref_id = ?", fin, id);
    }

    /** Đơn Mua trên sàn đã giao gồm hai sản phẩm, mỗi loại một món; ship 30.000đ */
    private long deliveredTwoLines(long a, BigDecimal ua, long b, BigDecimal ub) {
        long address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, status)
                values (?, 'QA', '0912345678', 'HCM', 'Q1', 'BN', '1 LL', 'HOME', 'ACTIVE') returning address_id""", Long.class, buyer);
        BigDecimal subtotal = ua.add(ub);
        BigDecimal fee = subtotal.multiply(new BigDecimal("0.06")).add(new BigDecimal("3000"));
        long order = jdbc.queryForObject("""
                insert into commerce.orders (user_id, address_id, order_status, shipping_fee, tax, subtotal_amount, total_amount, source_type, platform_fee)
                values (?, ?, 'DELIVERED', 30000, 0, ?, ? + 30000, 'DIRECT_SALE', ?) returning order_id""", Long.class, buyer, address, subtotal, subtotal, fee);
        jdbc.update("insert into trading.order_product (order_id, product_id, quantity, unit_price) values (?, ?, 1, ?)", order, a, ua);
        jdbc.update("insert into trading.order_product (order_id, product_id, quantity, unit_price) values (?, ?, 1, ?)", order, b, ub);
        jdbc.update("""
                insert into logistics.shipment (order_id, warehouse_id, carrier_name, shipping_fee, status, delivered_at)
                values (?, (select min(warehouse_id) from catalog.warehouse), 'GHN', 30000, 'DELIVERED', now() - interval '1 day')""", order);
        new StaffWorkGenerator(opsJdbc, opsTasks, settings, tx, taskProperties).payouts();
        return order;
    }

    private void acceptAndReceive(String c) {
        hold(c);
        complaints.accept(support, c, "Sai mô tả, chấp nhận trả", null);
        complaints.shipBack(buyer, c, null);
        complaints.sellerReceived(seller, c, true, null);
    }

    private BigDecimal buyerWallet() {
        return jdbc.queryForList("select balance from commerce.wallet where user_id = ?", BigDecimal.class, buyer).stream().findFirst().orElse(BigDecimal.ZERO);
    }

    @Test
    void returningWholeOrderThroughTwoClaimsRefundsTheShippingFeeOnce() {
        // ORD-01: hai yêu cầu trả từng món; yêu cầu hoàn sau cùng làm đủ cả đơn thì kèm phí ship lượt đi (đúng một lần)
        long a = product(new BigDecimal("12000"));
        long b = product(new BigDecimal("18000"));
        long order = deliveredTwoLines(a, new BigDecimal("12000"), b, new BigDecimal("18000"));
        String ca = complain(order, a, "NOT_AS_DESCRIBED", 1);
        String cb = complain(order, b, "NOT_AS_DESCRIBED", 1);
        acceptAndReceive(ca);
        acceptAndReceive(cb);
        BigDecimal before = buyerWallet();
        holdRefund(ca);
        assertMoney("12000", finance.refundClaims().stream().filter(x -> ca.equals(x.get("claim_id"))).findFirst().orElseThrow().get("proposed_amount"));
        finance.recordRefund(fin, ca, new BigDecimal("12000"), null);
        holdRefund(cb);
        assertMoney("48000", finance.refundClaims().stream().filter(x -> cb.equals(x.get("claim_id"))).findFirst().orElseThrow().get("proposed_amount"));
        finance.recordRefund(fin, cb, new BigDecimal("48000"), null);
        assertMoney("60000", buyerWallet().subtract(before)); // 30.000 hàng + 30.000 ship lượt đi
        assertEquals("RETURNED", orderStatus(order));
    }

    @Test
    void refundingOneClaimThenRejectingTheLastCompletesTheOrder() {
        // ORD-02: hoàn yêu cầu A khi B còn mở, sau đó từ chối B -> đơn không được kẹt RETURN_REQUESTED
        long a = product(new BigDecimal("12000"));
        long b = product(new BigDecimal("18000"));
        long order = deliveredTwoLines(a, new BigDecimal("12000"), b, new BigDecimal("18000"));
        String ca = complain(order, a, "NOT_AS_DESCRIBED", 1);
        String cb = complain(order, b, "NOT_AS_DESCRIBED", 1);
        acceptAndReceive(ca);
        holdRefund(ca);
        finance.recordRefund(fin, ca, new BigDecimal("12000"), null);
        assertEquals("RETURN_REQUESTED", orderStatus(order), "B còn mở");
        hold(cb);
        complaints.reject(support, cb, "Bằng chứng không đủ cho món thứ hai");
        assertEquals("COMPLETED", orderStatus(order), "món B người mua giữ lại: đơn hoàn tất");
    }

    @Test
    void refundRejectsUnderpaymentAndOverpaymentWithoutClosingOrMovingMoney() {
        String c = readyRefund();
        holdRefund(c);
        for (String wrong : List.of("1", "299999", "300001")) {
            assertThrows(ApiException.class, () -> finance.recordRefund(fin, c, new BigDecimal(wrong), null));
            assertEquals("AWAITING_RETURN", complaints.detail(c).get("status"));
        }
        assertEquals(0L, jdbc.queryForObject("select count(*) from commerce.complaint_refund where complaint_id = ?",
                Long.class, Long.parseLong(c.replace("CMP-", ""))));
        finance.recordRefund(fin, c, new BigDecimal("300000"), null);
        assertMoney("300000", jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, buyer));
        assertThrows(ApiException.class, () -> finance.recordRefund(fin, c, new BigDecimal("300000"), null));
        assertMoney("300000", jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, buyer));
    }

    @Test
    void financeCannotRefundWithoutOwningTheTask() {
        String c = readyRefund();
        assertThrows(ApiException.class, () -> finance.recordRefund(fin, c, new BigDecimal("300000"), null));
        holdRefund(c);
        long other = user("STAFF", "FINANCE");
        assertThrows(ApiException.class, () -> finance.recordRefund(other, c, new BigDecimal("300000"), null));
        finance.recordRefund(fin, c, new BigDecimal("300000"), null);
        assertEquals("REFUNDED", complaints.detail(c).get("status"));
    }

    /** Hàng trả về Seller, Buyer đã báo gửi; Seller chưa xác nhận nhận hàng */
    private String shippedBackToSeller() {
        long product = product(new BigDecimal("300000"));
        long order = deliveredOrder("DIRECT_SALE", product, 2, new BigDecimal("300000"));
        String c = complain(order, product, "NOT_AS_DESCRIBED", 1);
        hold(c);
        complaints.accept(support, c, "Chấp nhận sau đối chiếu bằng chứng", null);
        complaints.shipBack(buyer, c, null);
        return c;
    }

    private int activeTasks(String type, String c) {
        return jdbc.queryForObject("""
                select count(*) from ops.staff_task where task_type = ? and ref_type = 'COMPLAINT' and ref_id = ?
                  and status in ('OPEN', 'IN_PROGRESS')""", Integer.class, type, Long.parseLong(c.replace("CMP-", "")));
    }

    private void backdateShipBack(String c) {
        jdbc.update("update ops.complaint set shipped_back_at = now() - ? * interval '1 second' - interval '1 hour' where complaint_id = ?",
                settings.returnSellerConfirmWithin.toSeconds(), Long.parseLong(c.replace("CMP-", "")));
    }

    @Test
    void sellerSilentPastTheConfirmWindowOpensOneSupportReviewThatCanRefund() {
        // O01 (quyết định 28/11/2026): Buyer đã gửi trả quá 48 giờ mà Seller không xác nhận -> RETURN_REVIEW cho Support
        String c = shippedBackToSeller();
        refundTasks.openSellerSilent();
        assertEquals(0, activeTasks("RETURN_REVIEW", c), "còn trong hạn chờ Seller");
        backdateShipBack(c);
        refundTasks.openSellerSilent();
        refundTasks.openSellerSilent(); // chạy lặp không mở thêm
        assertEquals(1, activeTasks("RETURN_REVIEW", c));
        assertEquals("AWAITING_RETURN", complaints.detail(c).get("status"), "không tự coi là Seller đã nhận");
        long id = Long.parseLong(c.replace("CMP-", ""));
        jdbc.update("""
                update ops.staff_task set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = now()
                where task_type = 'RETURN_REVIEW' and ref_id = ? and status = 'OPEN'""", support, id);
        complaints.resolveReturn(support, c, "REFUND", "Vận đơn hoàn đã giao, người bán không phản hồi");
        assertEquals(0, activeTasks("RETURN_REVIEW", c));
        assertEquals(1, activeTasks("REFUND_APPROVAL", c), "Finance hoàn tiền sau quyết định của Support");
    }

    @Test
    void sellerConfirmingAfterTheReviewOpenedClosesThatReview() {
        String c = shippedBackToSeller();
        backdateShipBack(c);
        refundTasks.openSellerSilent();
        assertEquals(1, activeTasks("RETURN_REVIEW", c));
        complaints.sellerReceived(seller, c, true, null);
        assertEquals(0, activeTasks("RETURN_REVIEW", c), "Seller đã xác nhận hàng tốt: Support không cần xem xét");
        assertEquals(1, activeTasks("REFUND_APPROVAL", c));
    }

    @Test
    void supportCannotDecideDisputedReturnWithoutNewTask() {
        long product = product(new BigDecimal("300000"));
        long order = deliveredOrder("DIRECT_SALE", product, 2, new BigDecimal("300000"));
        String c = complain(order, product, "NOT_AS_DESCRIBED", 1);
        hold(c);
        complaints.accept(support, c, "Chấp nhận sau đối chiếu bằng chứng", null);
        complaints.shipBack(buyer, c, null);
        complaints.sellerReceived(seller, c, false, "Hàng trả về không đúng tình trạng");
        assertThrows(ApiException.class, () -> complaints.resolveReturn(support, c, "REFUND", "Chưa nhận task"));
        assertEquals("AWAITING_RETURN", complaints.detail(c).get("status"));
    }

    private String orderStatus(long order) {
        return jdbc.queryForObject("select order_status from commerce.orders where order_id = ?", String.class, order);
    }

    private static void assertMoney(String expected, Object actual) {
        assertEquals(0, new BigDecimal(expected).compareTo((BigDecimal) actual), "expected " + expected + " but was " + actual);
    }

    @Test
    @org.junit.jupiter.api.DisplayName("Chi tiết khiếu nại kèm sản phẩm lúc mua (bản chụp trên đơn) để CSKH đối chiếu, không theo bản người bán sửa sau")
    @SuppressWarnings("unchecked")
    void detailShowsListingAsPurchased() {
        long product = product(new BigDecimal("300000"));
        long order = deliveredOrder("DIRECT_SALE", product, 1, new BigDecimal("300000"));
        jdbc.update("""
                update trading.order_product set product_snapshot = cast(? as jsonb) where order_id = ? and product_id = ?""",
                "{\"product_name\": \"Bản lúc mua\", \"description\": \"Mô tả lúc mua\", \"product_condition\": \"Mới 99%\","
                        + " \"image_urls\": [\"http://localhost:5000/images/a.jpg\", \"http://localhost:5000/images/b.jpg\"]}", order, product);
        jdbc.update("update catalog.product set product_name = 'Đã sửa sau', description = 'Mô tả mới' where product_id = ?", product);
        String c = complain(order, product, "NOT_AS_DESCRIBED", null);

        Map<String, Object> listing = (Map<String, Object>) complaints.detail(c).get("listing");
        assertEquals(true, listing.get("from_snapshot"));
        assertEquals("Bản lúc mua", listing.get("product_name"));
        assertEquals("Mô tả lúc mua", listing.get("description"));
        assertEquals("Mới 99%", listing.get("condition"));
        assertEquals(2, ((List<?>) listing.get("images")).size());
        assertEquals("DIRECT_SALE", listing.get("source_type"));
        assertMoney("300000", listing.get("unit_price"));

        // Task chưa ai nhận: chi tiết và danh sách cho biết để CSKH nhận trước khi quyết định
        Map<String, Object> task = (Map<String, Object>) complaints.detail(c).get("task");
        assertEquals("OPEN", task.get("status"));
        hold(c);
        assertEquals(String.valueOf(support), ((Map<String, Object>) complaints.detail(c).get("task")).get("assignee_id"));
        Map<String, Object> row = ((List<Map<String, Object>>) complaints.list(null, null).get("data")).stream()
                .filter(m -> c.equals(m.get("complaint_id"))).findFirst().orElseThrow();
        assertEquals("DIRECT_SALE", row.get("source_type"));
        assertEquals("IN_PROGRESS", ((Map<String, Object>) row.get("task")).get("status"));
    }

    @Test
    void partialDirectReturnGoesToSellerAndRecalculatesFee() {
        long product = product(new BigDecimal("300000"));
        long order = deliveredOrder("DIRECT_SALE", product, 3, new BigDecimal("300000"));
        assertMoney("57000", payout(order).get("platform_fee"));

        String c = complain(order, product, "NOT_AS_DESCRIBED", 1);
        assertEquals("RETURN_REQUESTED", orderStatus(order));
        Map<String, Object> sellerView = complaints.sellerRespond(seller, c, "Hàng đã kiểm tra kỹ trước khi gửi", List.of());
        assertNotNull(sellerView.get("seller_response"));

        hold(c);
        Map<String, Object> accepted = complaints.accept(support, c, "Sai mô tả, chấp nhận trả", null);
        assertEquals("SELLER", accepted.get("return_to"));
        assertEquals("SELLER", accepted.get("return_shipping_payer"));
        assertNotNull(accepted.get("ship_back_by"));
        assertEquals(0L, jdbc.queryForObject("select count(*) from ops.return_package where complaint_id = ?", Long.class,
                Long.parseLong(c.replace("CMP-", ""))), "direct-sale returns do not go to the warehouse");

        // Hệ thống tạo vận đơn hoàn GHN về người bán: Buyer thấy mã, không thấy địa chỉ người bán
        Map<String, Object> waybill = (Map<String, Object>) ((Map<String, Object>) ((List<?>) complaints.listForBuyer(buyer).get("data")).stream()
                .map(x -> (Map<String, Object>) x).filter(x -> c.equals(x.get("complaint_id"))).findFirst().orElseThrow()).get("return_waybill");
        assertEquals("Người bán", waybill.get("destination"));
        String code = (String) waybill.get("code");
        assertTrue(code.startsWith("GHNRT"));
        // Báo đã gửi không nhập mã: dùng vận đơn hoàn hệ thống đã tạo
        assertEquals(code, complaints.shipBack(buyer, c, null).get("ship_back_tracking"));
        complaints.sellerReceived(seller, c, true, null);
        Map<String, Object> claim = finance.refundClaims().stream().filter(x -> c.equals(x.get("claim_id"))).findFirst().orElseThrow();
        assertMoney("300000", claim.get("proposed_amount")); // không hoàn ship lượt đi khi chỉ trả một phần

        holdRefund(c);
        Map<String, Object> refund = finance.recordRefund(fin, c, new BigDecimal("300000"), null);
        assertMoney("18000", refund.get("fee_refund"));
        assertMoney("39000", jdbc.queryForObject("select platform_fee from commerce.orders where order_id = ?", BigDecimal.class, order));
        Map<String, Object> p = payout(order);
        assertMoney("600000", p.get("gross_amount"));
        assertMoney("39000", p.get("platform_fee"));
        assertMoney("30000", p.get("seller_charges")); // phí gửi trả Seller chịu
        assertMoney("531000", p.get("net_amount"));    // 561.000 - 30.000
        assertEquals("SETTLED", jdbc.queryForObject("select status from commerce.seller_charge where order_id = ?", String.class, order));
        assertEquals("COMPLETED", orderStatus(order));
    }

    @Test
    void ghnCompensationRequiresItsOwnActiveTaskAndCreditsOnlyOnce() {
        long product = product(new BigDecimal("1000000"));
        long order = deliveredOrder("AUCTION", product, 1, new BigDecimal("1000000"));
        String complaint = complain(order, product, "DAMAGED", null);
        hold(complaint);
        complaints.accept(support, complaint, "Hư do vận chuyển", "TRANSPORT");
        long id = Long.parseLong(complaint.replace("CMP-", ""));
        long other = user("STAFF", "SUPPORT");
        assertThrows(ApiException.class, () -> complaints.updateGhnClaim(support, complaint, "APPROVED", new BigDecimal("500000"), null), "must claim the independent GHN task");
        assertEquals("FILED", ((Map<?, ?>) complaints.detail(complaint).get("ghn_claim")).get("status"));
        assertNotNull(complaints.detail(complaint).get("ghn_task"));
        // Recover pre-deployment carrier claims without reopening ReturnReview or duplicating work.
        jdbc.update("delete from ops.staff_task where task_type='GHN_CLAIM_REVIEW' and ref_type='GHN_CLAIM' and ref_id=?", id);
        ghnTasks.openEligible(id);
        ghnTasks.openEligible(id);
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.staff_task where task_type='GHN_CLAIM_REVIEW' and ref_type='GHN_CLAIM' and ref_id=?", Integer.class, id));
        long task = jdbc.queryForObject("select task_id from ops.staff_task where task_type='GHN_CLAIM_REVIEW' and ref_type='GHN_CLAIM' and ref_id=? and status='OPEN'", Long.class, id);
        staffTasks.claim(task, support);
        assertThrows(ApiException.class, () -> complaints.updateGhnClaim(other, complaint, "APPROVED", new BigDecimal("500000"), null));
        jdbc.update("update ops.staff_task set lease_expires_at=now()-interval '1 minute' where task_id=?", task);
        assertThrows(ApiException.class, () -> complaints.updateGhnClaim(support, complaint, "APPROVED", new BigDecimal("500000"), null), "expired synthetic leases must fail closed");
        jdbc.update("update ops.staff_task set lease_expires_at=null where task_id=?", task);
        complaints.updateGhnClaim(support, complaint, "APPROVED", new BigDecimal("500000"), "GHN chấp nhận");
        assertEquals("IN_PROGRESS", jdbc.queryForObject("select status from ops.staff_task where task_id=?", String.class, task));
        complaints.updateGhnClaim(support, complaint, "PAID", null, null);
        assertEquals("DONE", jdbc.queryForObject("select status from ops.staff_task where task_id=?", String.class, task));
        assertNull(complaints.detail(complaint).get("ghn_task"));
        ghnTasks.openEligible(id);
        assertNull(complaints.detail(complaint).get("ghn_task"), "terminal claims must not recover a new task");
        assertThrows(ApiException.class, () -> complaints.updateGhnClaim(support, complaint, "PAID", null, null));
        assertMoney("500000", jdbc.queryForObject("select balance from commerce.wallet where user_id=?", BigDecimal.class, seller));
        assertEquals(1, jdbc.queryForObject("select count(*) from commerce.wallet_transaction t join commerce.wallet w using(wallet_id) where w.user_id=? and t.transaction_type='GHN_COMPENSATION'", Integer.class, seller));
    }

    @Test
    void auctionReturnIsWholeLotAndRefundsFullCommission() {
        long product = product(new BigDecimal("1000000"));
        long order = deliveredOrder("AUCTION", product, 1, new BigDecimal("1000000"));
        assertMoney("60000", payout(order).get("platform_fee"));
        assertThrows(ApiException.class, () -> complain(order, product, "DEFECTIVE", 2));

        String c = complain(order, product, "DAMAGED", null);
        hold(c);
        assertThrows(ApiException.class, () -> complaints.accept(support, c, "Hư hỏng", null), "damage_cause required");
        Map<String, Object> accepted = complaints.accept(support, c, "Hư do vận chuyển", "TRANSPORT");
        assertEquals("WAREHOUSE", accepted.get("return_to"));
        assertEquals("GHN", accepted.get("return_shipping_payer"));
        assertMoney("0", accepted.get("return_shipping_fee"));
        assertEquals("FILED", ((Map<?, ?>) accepted.get("ghn_claim")).get("status"));

        long id = Long.parseLong(c.replace("CMP-", ""));
        jdbc.update("update ops.return_package set stage = 'COMPLETED', resolution = 'RETURNED_TO_SELLER', completed_at = now() where complaint_id = ?", id);
        holdRefund(c);
        Map<String, Object> refund = finance.recordRefund(fin, c, new BigDecimal("1030000"), null);
        assertMoney("60000", refund.get("fee_refund")); // hoàn 100% hoa hồng
        Map<String, Object> p = payout(order);
        assertEquals("CANCELLED", p.get("status"));
        assertMoney("0", p.get("net_amount"));
        assertEquals("RETURNED", orderStatus(order));
        assertEquals("REFUNDED", jdbc.queryForObject("select payment_status from commerce.orders where order_id = ?", String.class, order));
        assertEquals(0L, jdbc.queryForObject("select count(*) from commerce.seller_charge where order_id = ?", Long.class, order),
                "transport damage: Seller does not pay the return shipping");

        // Khiếu nại GHN: tiền bồi thường thuộc về Seller
        assertThrows(ApiException.class, () -> complaints.updateGhnClaim(support, c, "PAID", new BigDecimal("500000"), null));
        long ghnTask = jdbc.queryForObject("select task_id from ops.staff_task where task_type='GHN_CLAIM_REVIEW' and ref_type='GHN_CLAIM' and ref_id=? and status='OPEN'", Long.class, id);
        staffTasks.claim(ghnTask, support);
        complaints.updateGhnClaim(support, c, "APPROVED", new BigDecimal("500000"), "GHN chấp nhận");
        complaints.updateGhnClaim(support, c, "PAID", null, null);
        assertMoney("500000", jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, seller));
    }

    @Test
    void expiredShipBackClosesComplaintAndCompletesOrder() {
        long product = product(new BigDecimal("500000"));
        long order = deliveredOrder("AUCTION", product, 1, new BigDecimal("500000"));
        String c = complain(order, product, "DEFECTIVE", null);
        hold(c);
        complaints.accept(support, c, "Lỗi kỹ thuật", "ORIGINAL");
        long id = Long.parseLong(c.replace("CMP-", ""));
        // Hàng đấu giá về kho: vận đơn hoàn của Buyer chính là mã kiện hoàn Operations chờ nhận
        assertEquals(jdbc.queryForObject("select tracking_code from ops.return_package where complaint_id = ?", String.class, id),
                jdbc.queryForObject("select return_waybill_code from ops.complaint where complaint_id = ?", String.class, id));
        assertEquals("ON_HOLD", payout(order).get("status"));
        jdbc.update("update ops.complaint set ship_back_by = now() - interval '1 minute' where complaint_id = ?", id);
        assertThrows(ApiException.class, () -> complaints.shipBack(buyer, c, null), "deadline passed");
        assertTrue(complaints.closeExpired() >= 1);
        assertEquals("CLOSED", jdbc.queryForObject("select status from ops.complaint where complaint_id = ?", String.class, id));
        assertEquals(0L, jdbc.queryForObject("select count(*) from ops.return_package where complaint_id = ?", Long.class, id));
        assertEquals("COMPLETED", orderStatus(order));
        assertEquals("NOT_ELIGIBLE", payout(order).get("status"));
    }

    @Autowired
    com.nexus.backend.wallet.service.SellerWalletService sellerWallet;

    @Test
    @SuppressWarnings("unchecked")
    void returnShippingFeeIsTakenFromSellerWalletFirst() {
        long product = product(new BigDecimal("200000"));
        long order = deliveredOrder("DIRECT_SALE", product, 1, new BigDecimal("200000"));
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 100000, 0)"
                + " on conflict (user_id) do update set balance = 100000", seller);
        String c = complain(order, product, "NOT_AS_DESCRIBED", null);
        hold(c);
        complaints.accept(support, c, "Sai mô tả", null);
        complaints.shipBack(buyer, c, null);
        complaints.sellerReceived(seller, c, true, null);
        holdRefund(c);
        finance.recordRefund(fin, c, new BigDecimal("230000"), null);
        BigDecimal fee = jdbc.queryForObject("select amount from commerce.seller_charge where order_id = ?", BigDecimal.class, order);
        // Ví đủ số dư: trừ ngay vào ví, không chờ khoản giải ngân sau
        assertEquals("SETTLED", jdbc.queryForObject("select status from commerce.seller_charge where order_id = ?", String.class, order));
        assertMoney(new BigDecimal("100000").subtract(fee).toPlainString(),
                jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, seller));
        assertEquals(1L, jdbc.queryForObject("select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id = t.wallet_id"
                + " where w.user_id = ? and t.transaction_type = 'RETURN_SHIPPING_FEE'", Long.class, seller));
        // Ví Seller hiện giao dịch trừ phí kèm đơn và thời điểm
        Map<String, Object> tx = ((List<Map<String, Object>>) sellerWallet.wallet(seller).get("transactions")).stream()
                .filter(t -> "RETURN_SHIPPING_FEE".equals(t.get("type"))).findFirst().orElseThrow();
        assertNotNull(tx.get("order_id"));
        assertNotNull(tx.get("created_at"));
    }

    /** Đơn có VAT 10% (như đơn đấu giá): cộng thuế vào tổng đơn */
    private void addVat(long order, BigDecimal tax) {
        jdbc.update("update commerce.orders set tax = ?, total_amount = total_amount + ? where order_id = ?", tax, tax, order);
    }

    private String receivedClaim(long order, long product, Integer qty) {
        String c = complain(order, product, "NOT_AS_DESCRIBED", qty);
        hold(c);
        complaints.accept(support, c, "Chấp nhận sau đối chiếu bằng chứng", null);
        complaints.shipBack(buyer, c, null);
        complaints.sellerReceived(seller, c, true, null);
        return c;
    }

    private Object proposed(String c) {
        return finance.refundClaims().stream().filter(x -> c.equals(x.get("claim_id"))).findFirst().orElseThrow().get("proposed_amount");
    }

    @Test
    void wholeReturnRefundsTheVatTooSoTheBuyerGetsBackEverythingPaid() {
        // REF-NEW-01: hàng 120.000 + VAT 12.000 + ship 30.000 = 162.000 phải hoàn đủ, không thiếu VAT
        long product = product(new BigDecimal("120000"));
        long order = deliveredOrder("DIRECT_SALE", product, 1, new BigDecimal("120000"));
        addVat(order, new BigDecimal("12000"));
        String c = receivedClaim(order, product, null);
        assertMoney("162000", proposed(c));
        assertMoney("162000", ((Map<?, ?>) complaints.detail(c).get("refund")).get("total")); // người mua thấy cùng số tiền hoàn dự kiến
        BigDecimal before = buyerWallet();
        holdRefund(c);
        finance.recordRefund(fin, c, new BigDecimal("162000"), null);
        assertMoney("162000", buyerWallet().subtract(before));
    }

    @Test
    void partialThenFinalClaimSplitVatAndRefundExactlyWhatWasPaid() {
        // Hai món 100.000 + VAT 20.000 + ship 30.000 = 250.000: trả một món hoàn 110.000 (gồm VAT), món cuối hoàn 140.000 (gồm ship)
        long pa = product(new BigDecimal("100000"));
        long pb = product(new BigDecimal("100000"));
        long order = deliveredTwoLines(pa, new BigDecimal("100000"), pb, new BigDecimal("100000"));
        addVat(order, new BigDecimal("20000"));
        String first = receivedClaim(order, pa, null);
        assertMoney("110000", proposed(first));
        holdRefund(first);
        finance.recordRefund(fin, first, new BigDecimal("110000"), null);
        String last = receivedClaim(order, pb, null);
        assertMoney("140000", proposed(last));
        holdRefund(last);
        finance.recordRefund(fin, last, new BigDecimal("140000"), null);
        assertEquals("RETURNED", orderStatus(order));
    }

    @Test
    void fullAuctionReturnIncludesAlreadyAppliedDeposit() {
        long product = product(new BigDecimal("120000"));
        long order = deliveredOrder("AUCTION", product, 1, new BigDecimal("120000"));
        jdbc.update("update commerce.orders set tax=12000, deposit_applied=10000, total_amount=152000 where order_id=?", order);
        String c = complain(order, product, "NOT_AS_DESCRIBED", null);
        assertMoney("162000", com.nexus.backend.staffops.finance.ClaimRefund.of(jdbc, com.nexus.backend.staffops.common.Ops.parse("CMP", c)).total());
        assertMoney("162000", ((Map<?, ?>)complaints.detail(c).get("refund")).get("total"));
    }

    @Test
    void refundedHistoryUsesPostedAmountEvenIfInvoiceChangesLater() {
        long product = product(new BigDecimal("100000"));
        long order = deliveredOrder("DIRECT_SALE", product, 1, new BigDecimal("100000"));
        String c = receivedClaim(order, product, null);
        holdRefund(c);
        finance.recordRefund(fin, c, new BigDecimal("130000"), null);
        addVat(order, new BigDecimal("10000"));
        Map<?, ?> refund = (Map<?, ?>) complaints.detail(c).get("refund");
        assertMoney("130000", refund.get("total"));
        assertEquals(true, refund.get("posted"));
        assertNotNull(refund.get("recorded_at"));
    }

    @Test
    void sellerFlaggedReturnWaitsForSupportReview() {
        long product = product(new BigDecimal("200000"));
        long order = deliveredOrder("DIRECT_SALE", product, 1, new BigDecimal("200000"));
        String c = complain(order, product, "MISSING_PARTS", null);
        hold(c);
        complaints.accept(support, c, "Thiếu phụ kiện", null);
        assertThrows(ApiException.class, () -> complaints.sellerReceived(seller, c, false, null), "note required");
        complaints.sellerReceived(seller, c, false, "Hàng trả về bị tráo");
        assertFalse(finance.refundClaims().stream().anyMatch(x -> c.equals(x.get("claim_id"))));
        jdbc.update("update ops.staff_task set status='IN_PROGRESS', assignee_id=?, claimed_at=now() where task_type='RETURN_REVIEW' and ref_id=? and ref_type='COMPLAINT'",
                support, Long.parseLong(c.replace("CMP-", "")));
        complaints.resolveReturn(support, c, "REFUND", "Kiểm tra video mở hộp, hàng đúng");
        Map<String, Object> claim = finance.refundClaims().stream().filter(x -> c.equals(x.get("claim_id"))).findFirst().orElseThrow();
        assertMoney("230000", claim.get("proposed_amount")); // trả toàn bộ đơn: hoàn cả ship lượt đi
        holdRefund(c);
        Map<String, Object> refund = finance.recordRefund(fin, c, new BigDecimal("230000"), null);
        assertMoney("15000", refund.get("fee_refund")); // 6% x 200.000 + 3.000: trả toàn bộ thì phí 0
        assertEquals("RETURNED", orderStatus(order));
        assertEquals("CANCELLED", payout(order).get("status"));
        // Phí gửi trả không trừ được vào khoản giải ngân nào: để OPEN
        assertEquals("OPEN", jdbc.queryForObject("select status from commerce.seller_charge where order_id = ?", String.class, order));
    }

    @Test
    void otherSellersCannotSeeComplaint() {
        long product = product(new BigDecimal("200000"));
        long order = deliveredOrder("DIRECT_SALE", product, 1, new BigDecimal("200000"));
        String c = complain(order, product, "MISSING_PARTS", null);
        long other = user("SELLER");
        assertThrows(ApiException.class, () -> complaints.detailForSeller(other, c));
        assertEquals(1, ((List<?>) complaints.listForSeller(seller, null).get("data")).size());
    }
}
