package com.nexus.backend.staffops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.staffops.consignment.ConsignmentService;
import com.nexus.backend.staffops.consignment.StaffConsignmentService;
import com.nexus.backend.staffops.warehouse.StaffWarehouseService;
import com.nexus.backend.task.config.TaskLeaseProperties;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/**
 * Ký gửi Premium v0.8 (mục 5.2, 5.4-5.6, 6.7; AT-16, AT-17, AT-21..27). Chạy trong transaction của test và rollback.
 * Phí Premium tier 2 (giá thị trường 5-20 triệu) = 499.000đ, tier 1 = 299.000đ.
 */
@SpringBootTest(properties = "app.ops.generator.enabled=true")
@Transactional
class ConsignmentPremiumV08IntegrationTest {

    @Autowired ConsignmentService consignments;
    @Autowired StaffConsignmentService staffConsignments;
    @Autowired StaffWarehouseService warehouse;
    @Autowired JdbcTemplate jdbc;
    @Autowired OpsJdbc opsJdbc;
    @Autowired OpsTasks opsTasks;
    @Autowired OpsSettings settings;
    @Autowired TransactionTemplate tx;
    @Autowired TaskLeaseProperties taskProperties;

    long seller;
    long auction;
    long ops;

    @BeforeEach
    void users() {
        for (String role : List.of("BUYER", "SELLER")) {
            jdbc.update("insert into identity.role (role_name) values (?) on conflict (role_name) do nothing", role);
        }
        seller = user("SELLER");
        auction = user("STAFF", "AUCTION");
        ops = user("STAFF", "OPERATIONS");
        jdbc.update("insert into commerce.wallet (user_id, balance) values (?, 1000000)", seller);
    }

    private long user(String role, String... groups) {
        String name = "zq-cp-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        for (String g : groups) {
            jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, ?)", id, g);
        }
        return id;
    }

    private BigDecimal wallet() {
        return jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, seller);
    }

    private void hold(String taskType, long refId, long staff) {
        int n = jdbc.update("""
                update ops.staff_task set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = now()
                where task_type = ? and ref_id = ? and status = 'OPEN'""", staff, taskType, refId);
        assertEquals(1, n, "open task " + taskType);
    }

    private String status(String consignment) {
        return jdbc.queryForObject("select status from ops.consignment where consignment_id = ?", String.class, id(consignment));
    }

    private static long id(String consignment) {
        return PublicId.parse("CSG", consignment);
    }

    /** Hồ sơ Premium đã đồng ý báo giá tier 2 (giá thị trường ~10 triệu) và đã trả phí 499.000đ */
    private String paidPremium() {
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        long wh = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values (?, 'Test') returning warehouse_id",
                Long.class, "cp-" + UUID.randomUUID());
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel, product_condition, description)
                values (?, ?, 10000000, 'ACTIVE', 'APPROVED', 'CONSIGNMENT', 'Like new', 'A premium watch in very good condition') returning product_id""",
                Long.class, category, "cp-" + UUID.randomUUID());
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)", seller, wh, product);
        // Giá sàn mong muốn bắt buộc khi gửi yêu cầu ký gửi
        assertThrows(ApiException.class, () -> consignments.create(seller, PublicId.format(PublicId.PRODUCT, product), "PREMIUM", null));
        String c = (String) consignments.create(seller, PublicId.format(PublicId.PRODUCT, product), "PREMIUM", new BigDecimal("2000000")).get("consignment_id");
        hold("CONSIGNMENT_REQUEST", id(c), auction);
        staffConsignments.propose(auction, c, new HashMap<>(Map.of("opening_bid", 6000000, "estimate_low", 8000000,
                "estimate_high", 12000000, "reserve_price", 9000000, "bid_increment", 300000)));
        String proposal = jdbc.queryForObject("select 'PRP-' || lpad(proposal_id::text, greatest(3, length(proposal_id::text)), '0') from ops.consignment_proposal where consignment_id = ? and status = 'ACTIVE'",
                String.class, id(c));
        consignments.accept(seller, c, proposal);
        consignments.payFee(seller, c);
        assertEquals(0, new BigDecimal("501000").compareTo(wallet()));
        return c;
    }

    private String inbound(String consignment) {
        return "INB-" + jdbc.queryForObject("select lpad(inbound_id::text, 3, '0') from ops.inbound_order where consignment_id = ?",
                String.class, id(consignment));
    }

    private void receive(String consignment, Map<String, Boolean> checklist, String note) {
        String inb = inbound(consignment);
        hold("INBOUND_RECEIVE", PublicId.parse("INB", inb), ops);
        Map<String, MultipartFile> photos = new HashMap<>();
        for (String slot : List.of("front", "seal", "back", "item")) {
            photos.put("photo_" + slot, new MockMultipartFile("photo_" + slot, slot + ".jpg", "image/jpeg", new byte[]{1, 2, 3}));
        }
        warehouse.receive(ops, inb, new BigDecimal("1.0"), true, true, null, note, photos, checklist);
    }

    @Test
    void cleanReceiptOpensOneWorkingDayCheckAndMatchMakesItSchedulable() {
        String c = paidPremium();
        assertEquals("INBOUND_CREATED", status(c));
        receive(c, Map.of(), null); // không cần nhập vị trí kho
        assertEquals("RECEIVED", status(c));
        var due = jdbc.queryForObject("""
                select sla_due_at - created_at from ops.staff_task where task_type = 'PREMIUM_CHECK' and ref_id = ? and status = 'OPEN'""",
                org.postgresql.util.PGInterval.class, id(c));
        assertTrue(due.getDays() >= 1 && due.getDays() <= 3, "1 working day (3 across a weekend)");
        hold("PREMIUM_CHECK", id(c), auction);
        staffConsignments.premiumCheck(auction, c, "MATCH", null, null);
        assertEquals("VERIFIED", status(c));
        // Ảnh Operations hiện trên phiên kèm nhãn "đã kiểm tra tại kho" (mục 5.4)
        long auctionId = jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, reserve_price, status)
                select product_id, now() + interval '1 day', now() + interval '2 days', 300000, 6000000, 9000000, 'SCHEDULED'
                from ops.consignment where consignment_id = ? returning auction_id""", Long.class, id(c));
        jdbc.update("update ops.consignment set auction_id = ? where consignment_id = ?", auctionId, id(c));
        var detail = auctionQueries.auctionDetail(PublicId.format(PublicId.AUCTION, auctionId));
        assertTrue(detail.warehouseVerified());
        assertEquals(4, detail.warehousePhotos().size());
    }

    @Autowired com.nexus.backend.auction.service.AuctionQueryService auctionQueries;

    @Test
    void withdrawBeforeArrivalRefundsInFullAndCancelsInbound() {
        String c = paidPremium();
        consignments.withdraw(seller, c); // AT-22
        assertEquals("WITHDRAWN", status(c));
        assertEquals(0, new BigDecimal("1000000").compareTo(wallet()));
        assertEquals("CANCELLED", jdbc.queryForObject("select status from ops.inbound_order where consignment_id = ?", String.class, id(c)));
    }

    @Test
    void withdrawAfterArrivalKeepsTwentyPercentAndReturnsGoods() {
        String c = paidPremium();
        receive(c, Map.of(), null);
        consignments.withdraw(seller, c); // AT-23
        assertEquals(0, new BigDecimal("900200").compareTo(wallet())); // 501.000 + 80% x 499.000
        assertEquals("SELLER", jdbc.queryForObject("select shipping_paid_by from ops.consignment_return where consignment_id = ?", String.class, id(c)));
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.staff_task where task_type = 'CONSIGNMENT_RETURN' and status = 'OPEN'"
                + " and ref_id = (select return_id from ops.consignment_return where consignment_id = ?)", Integer.class, id(c)));
    }

    @Test
    @DisplayName("Trả hàng về Seller: chờ kho -> giao GHN -> GHN báo đã giao -> Seller xác nhận đã nhận; người khác không xem được")
    void returnShipmentIsTrackedUntilSellerConfirmsReceipt() {
        String c = paidPremium();
        receive(c, Map.of(), null);
        consignments.withdraw(seller, c);
        Map<String, Object> pending = consignments.returnDetail(seller, c);
        assertEquals("PENDING", pending.get("status"));
        assertEquals("GHN", pending.get("carrier"));
        assertThrows(ApiException.class, () -> consignments.returnDetail(user("SELLER"), c));
        assertThrows(ApiException.class, () -> consignments.confirmReturnReceived(seller, c)); // chưa giao GHN thì chưa xác nhận được
        String returnId = (String) pending.get("return_id");
        // Hàng chờ trả vẫn nằm trong kho (hồ sơ đã đóng nhưng chưa giao GHN)
        String item = "ITM-" + String.format("%03d", jdbc.queryForObject(
                "select i.inventory_id from catalog.inventory i join ops.consignment c on c.product_id = i.product_id where c.consignment_id = ? limit 1",
                Long.class, id(c)));
        assertTrue(warehouse.vaultItemList().stream().anyMatch(v -> item.equals(v.get("item_id"))));
        long task = jdbc.queryForObject("select task_id from ops.staff_task where task_type = 'CONSIGNMENT_RETURN' and status = 'OPEN' and ref_id = ?",
                Long.class, Long.parseLong(returnId.replaceAll("\\D", "")));
        jdbc.update("update ops.staff_task set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = now(), lease_expires_at = now() + interval '1 hour' where task_id = ?",
                ops, task);
        // Người bán chưa có địa chỉ: chưa tạo được vận đơn trả hàng
        assertThrows(ApiException.class, () -> warehouse.handOverReturn(ops, returnId, null, null));
        jdbc.update("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, is_default, status)
                values (?, 'QA Seller', '0912345678', 'Hồ Chí Minh', 'Quận 1', 'Phường Bến Nghé', '1 Lê Lợi', 'HOME', true, 'ACTIVE')""", seller);
        // Mã vận đơn do GHN tạo khi bàn giao (GHN chưa cấu hình trong test: mã demo), Operations không tự nhập
        warehouse.handOverReturn(ops, returnId, null, null);
        String tracking = jdbc.queryForObject("select tracking_code from ops.consignment_return where consignment_id = ?", String.class, id(c));
        assertTrue(tracking.startsWith("GHNDEMO-RT-"));
        assertThrows(ApiException.class, () -> warehouse.handOverReturn(ops, returnId, null, null));
        assertTrue(warehouse.vaultItemList().stream().noneMatch(v -> item.equals(v.get("item_id")))); // đã giao GHN: rời kho
        warehouse.ghnDemoReturnDelivered(ops, returnId);
        assertTrue(warehouse.vaultItemList().stream().noneMatch(v -> item.equals(v.get("item_id"))));
        Map<String, Object> delivered = consignments.returnDetail(seller, c);
        assertEquals("DELIVERED", delivered.get("status"));
        assertEquals(tracking, delivered.get("tracking_code"));
        assertTrue(delivered.get("delivered_at") != null);
        assertEquals("RECEIVED", consignments.confirmReturnReceived(seller, c).get("status"));
        assertTrue(warehouse.vaultItemList().stream().noneMatch(v -> item.equals(v.get("item_id")))); // người bán đã nhận: không quay lại kho
        assertThrows(ApiException.class, () -> consignments.confirmReturnReceived(seller, c));
    }

    @Test
    void ghnDemoAutoArriveOnFeePaymentLetsOperationsReceiveRightAway() {
        org.springframework.test.util.ReflectionTestUtils.setField(consignments, "ghnDemoAutoArrive", true);
        try {
            String c = paidPremium();
            Map<String, Object> o = jdbc.queryForMap("select status, tracking_code, picked_up_at, arrived_at from ops.inbound_order where consignment_id = ?", id(c));
            assertEquals("ARRIVED", o.get("status"));
            assertTrue(((String) o.get("tracking_code")).startsWith("GHNDEMO-IN-"));
            assertTrue(o.get("picked_up_at") != null && o.get("arrived_at") != null);
            receive(c, Map.of(), null);
            assertEquals("RECEIVED", jdbc.queryForObject("select status from ops.inbound_order where consignment_id = ?", String.class, id(c)));
            assertEquals("RECEIVED", status(c));
        } finally {
            org.springframework.test.util.ReflectionTestUtils.setField(consignments, "ghnDemoAutoArrive", false);
        }
    }

    @Test
    void ghnDemoArrivalEventMovesInTransitToArrivedAndWithdrawThenKeepsTwentyPercent() {
        String c = paidPremium();
        assertEquals("IN_TRANSIT", jdbc.queryForObject("select status from ops.inbound_order where consignment_id = ?", String.class, id(c)));
        warehouse.ghnDemoArrived(ops, inbound(c));
        assertEquals("ARRIVED", jdbc.queryForObject("select status from ops.inbound_order where consignment_id = ?", String.class, id(c)));
        assertThrows(ApiException.class, () -> warehouse.ghnDemoArrived(ops, inbound(c)));
        consignments.withdraw(seller, c); // hàng đã tới kho (GHN giao xong): giữ 20%, trả hàng
        assertEquals(0, new BigDecimal("900200").compareTo(wallet()));
        assertEquals("CANCELLED", jdbc.queryForObject("select status from ops.inbound_order where consignment_id = ?", String.class, id(c)));
        assertEquals("SELLER", jdbc.queryForObject("select shipping_paid_by from ops.consignment_return where consignment_id = ?", String.class, id(c)));
    }

    @Test
    void scheduledCannotBeWithdrawn() {
        String c = paidPremium();
        jdbc.update("update ops.consignment set status = 'SCHEDULED' where consignment_id = ?", id(c));
        assertThrows(ApiException.class, () -> consignments.withdraw(seller, c)); // AT-24
    }

    @Test
    void counterfeitSuspicionIsRejectedWithoutRefundAndThirtyPoints() {
        String c = paidPremium();
        assertThrows(ApiException.class, () -> receive(c, Map.of("suspected_counterfeit", true), " ")); // ghi chú bắt buộc
        jdbc.update("update ops.staff_task set status = 'OPEN', assignee_id = null, claimed_at = null where task_type = 'INBOUND_RECEIVE' and status = 'IN_PROGRESS' and assignee_id = ?", ops);
        receive(c, Map.of("suspected_counterfeit", true), "Serial engraving looks fake");
        assertEquals("DISCREPANCY", status(c)); // AT-25
        hold("PREMIUM_CHECK", id(c), auction);
        staffConsignments.premiumCheck(auction, c, "REJECT", "Counterfeit confirmed", null); // AT-27
        assertEquals("REJECTED", status(c));
        assertEquals(0, new BigDecimal("501000").compareTo(wallet()));
        assertEquals(0, new BigDecimal("70").compareTo(jdbc.queryForObject(
                "select score from identity.reputation_score where user_id = ? and role = 'SELLER'", BigDecimal.class, seller)));
        assertEquals("REJECTED", jdbc.queryForObject("select reason from ops.consignment_return where consignment_id = ?", String.class, id(c)));
    }

    private String adjusted() {
        String c = paidPremium();
        receive(c, Map.of("missing_accessories", true), "Box and papers missing");
        hold("PREMIUM_CHECK", id(c), auction);
        staffConsignments.premiumCheck(auction, c, "ADJUST", "Value lower without papers",
                new HashMap<>(Map.of("opening_bid", 2000000, "estimate_low", 3000000, "estimate_high", 4000000,
                        "reserve_price", 3000000, "bid_increment", 100000)));
        assertEquals("PROPOSED", status(c));
        return c;
    }

    @Test
    void withdrawingAfterAdjustKeepsInspectionFeeRefundsTheRestAndReturnsGoods() {
        // QA nghi ngờ 27/11: Premium đã trả phí -> ADJUST -> rút thì trước đây không hoàn phí, không trả hàng
        String c = adjusted();
        BigDecimal before = wallet();
        consignments.withdraw(seller, c);
        assertEquals("WITHDRAWN", status(c));
        assertEquals(0, new BigDecimal("399200").compareTo(wallet().subtract(before)), "giữ 20% phí kiểm định, hoàn 80% của 499.000");
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.consignment_return where consignment_id = ?", Integer.class, id(c)),
                "hàng đang ở kho được trả về người bán");
    }

    @Test
    void withdrawingAfterAskingToReviseAnAdjustedQuoteAlsoRefundsAndReturns() {
        String c = adjusted();
        String proposal = jdbc.queryForObject("select 'PRP-' || lpad(proposal_id::text, greatest(3, length(proposal_id::text)), '0') from ops.consignment_proposal where consignment_id = ? and status = 'ACTIVE'",
                String.class, id(c));
        consignments.requestRevision(seller, c, proposal, "Muốn xem lại giá sàn");
        BigDecimal before = wallet();
        consignments.withdraw(seller, c);
        assertEquals(0, new BigDecimal("399200").compareTo(wallet().subtract(before)));
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.consignment_return where consignment_id = ?", Integer.class, id(c)));
    }

    @Test
    void reviseAfterAdjustThenAgreeingTheNewQuoteDoesNotChargeTheFeeAgain() {
        // A03 (rà soát 28/11): ADJUST -> Seller xin xem lại -> báo giá mới -> đồng ý: phí đã trả vẫn được tính, không quay về chờ trả phí
        String c = adjusted();
        String adjustedQuote = jdbc.queryForObject("select 'PRP-' || lpad(proposal_id::text, greatest(3, length(proposal_id::text)), '0') from ops.consignment_proposal where consignment_id = ? and status = 'ACTIVE'",
                String.class, id(c));
        consignments.requestRevision(seller, c, adjustedQuote, "Muốn xem lại giá sàn");
        hold("CONSIGNMENT_REQUEST", id(c), auction);
        staffConsignments.propose(auction, c, new HashMap<>(Map.of("opening_bid", 6000000, "estimate_low", 8000000,
                "estimate_high", 12000000, "reserve_price", 9000000, "bid_increment", 300000)));
        String revised = jdbc.queryForObject("select 'PRP-' || lpad(proposal_id::text, greatest(3, length(proposal_id::text)), '0') from ops.consignment_proposal where consignment_id = ? and status = 'ACTIVE'",
                String.class, id(c));
        BigDecimal before = wallet();
        consignments.accept(seller, c, revised);
        assertEquals("VERIFIED", status(c), "đã trả phí và hàng đã ở kho: không chờ trả phí lần hai");
        assertEquals(0, before.compareTo(wallet()), "không trừ phí lần nữa (cùng tier, không có chênh lệch hoàn)");
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.inbound_order where consignment_id = ?", Integer.class, id(c)), "không tạo inbound thứ hai");
    }

    @Test
    void adjustToLowerTierRefundsDifferenceWhenSellerAgreesAgain() {
        String c = paidPremium();
        receive(c, Map.of("missing_accessories", true), "Box and papers missing");
        hold("PREMIUM_CHECK", id(c), auction);
        staffConsignments.premiumCheck(auction, c, "ADJUST", "Value lower without papers",
                new HashMap<>(Map.of("opening_bid", 2000000, "estimate_low", 3000000, "estimate_high", 4000000,
                        "reserve_price", 3000000, "bid_increment", 100000)));
        assertEquals("PROPOSED", status(c)); // AT-26
        String proposal = jdbc.queryForObject("select 'PRP-' || lpad(proposal_id::text, greatest(3, length(proposal_id::text)), '0') from ops.consignment_proposal where consignment_id = ? and status = 'ACTIVE'",
                String.class, id(c));
        consignments.accept(seller, c, proposal);
        assertEquals("VERIFIED", status(c)); // không phải trả phí lần nữa
        assertEquals(0, new BigDecimal("701000").compareTo(wallet())); // hoàn 499.000 - 299.000
    }

    @Test
    void customReserveRelistWorksWithoutBuyNowAndRejectsBadInputWith400() {
        // AUC-02: báo giá không có giá Mua ngay (null) không được làm lỗi 500; đầu vào sai trả 400
        String c = paidPremium();
        jdbc.update("update ops.consignment set status = 'UNSOLD' where consignment_id = ?", id(c));
        jdbc.update("update ops.consignment_proposal set buy_now_price = null where consignment_id = ?", id(c));
        for (Object bad : java.util.Arrays.asList("abc", -1, 0, null)) {
            Map<String, Object> input = new HashMap<>();
            input.put("reserve_option", "CUSTOM");
            input.put("reserve_price", bad);
            ApiException ex = assertThrows(ApiException.class, () -> consignments.relist(seller, c, input), "giá " + bad);
            assertEquals(org.springframework.http.HttpStatus.BAD_REQUEST, ex.getStatus(), "giá " + bad);
        }
        consignments.relist(seller, c, new HashMap<>(Map.of("reserve_option", "CUSTOM", "reserve_price", 4000000)));
        assertEquals("4000000", jdbc.queryForObject("select relist_request->>'reserve_price' from ops.consignment where consignment_id = ?",
                String.class, id(c)));
    }

    @Test
    void withdrawingAnUnscheduledRelistGivesBackTheFreeRightOrTheFee() {
        // A09 (quyết định 28/11/2026): quyền miễn phí chỉ dùng khi yêu cầu được giữ; rút trước khi lên lịch thì trả lại
        String c = paidPremium();
        jdbc.update("update ops.consignment set status = 'UNSOLD' where consignment_id = ?", id(c));
        consignments.relist(seller, c, Map.of());
        consignments.withdrawRelist(seller, c);
        assertEquals(Boolean.FALSE, jdbc.queryForObject("select relist_benefit_used from ops.consignment where consignment_id = ?", Boolean.class, id(c)));
        assertEquals(0, jdbc.queryForObject("select count(*) from ops.staff_task where task_type = 'CONSIGNMENT_REQUEST' and ref_id = ? and status in ('OPEN', 'IN_PROGRESS')",
                Integer.class, id(c)), "task xếp lịch của yêu cầu đã rút bị huỷ");
        assertThrows(ApiException.class, () -> consignments.withdrawRelist(seller, c), "không còn yêu cầu để rút");
        // Gửi lại vẫn miễn phí
        consignments.relist(seller, c, Map.of());
        assertEquals(0, new BigDecimal("501000").compareTo(wallet()));
        // Lần tính phí: rút thì hoàn đúng phí đã trừ
        jdbc.update("update ops.consignment set status = 'UNSOLD', relist_request = null where consignment_id = ?", id(c));
        consignments.relist(seller, c, Map.of());
        assertEquals(0, new BigDecimal("2000").compareTo(wallet()));
        consignments.withdrawRelist(seller, c);
        assertEquals(0, new BigDecimal("501000").compareTo(wallet()), "hoàn 499.000 phí đã trừ");
        assertEquals(Boolean.TRUE, jdbc.queryForObject("select relist_benefit_used from ops.consignment where consignment_id = ?", Boolean.class, id(c)),
                "quyền miễn phí đã dùng ở lần trước vẫn tính là đã dùng");
    }

    @Test
    void afterUnsoldFirstRelistIsFreeSecondIsChargedAndDeclineRefundsOnce() {
        String c = paidPremium();
        jdbc.update("update ops.consignment set status = 'UNSOLD' where consignment_id = ?", id(c));
        consignments.relist(seller, c, Map.of()); // AT-16 lần đầu miễn phí
        assertEquals(0, new BigDecimal("501000").compareTo(wallet()));
        jdbc.update("update ops.consignment set status = 'UNSOLD', relist_request = null where consignment_id = ?", id(c));
        consignments.relist(seller, c, Map.of()); // lần hai tính phí
        assertEquals(0, new BigDecimal("2000").compareTo(wallet()));
        // Đã dùng quyền lợi một lần nên không tái đấu giá nữa thì không được hoàn
        jdbc.update("update ops.consignment set status = 'UNSOLD', relist_request = null where consignment_id = ?", id(c));
        consignments.declineRelist(seller, c);
        assertEquals("CLOSED", status(c));
        assertEquals(0, new BigDecimal("2000").compareTo(wallet()));
    }

    @Test
    void winnerDefaultLetsSellerDeclineAndGetFeeBackOnce() {
        String c = paidPremium();
        long auctionId = jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, reserve_price, status, winner_id, settlement_status)
                select product_id, now() - interval '2 days', now() - interval '1 day', 300000, 6000000, 9000000, 'ENDED', ?, 'NOT_COMPLETED'
                from ops.consignment where consignment_id = ? returning auction_id""", Long.class, user("BUYER"), id(c));
        jdbc.update("update ops.consignment set status = 'SCHEDULED', auction_id = ? where consignment_id = ?", auctionId, id(c));
        new StaffWorkGenerator(opsJdbc, opsTasks, settings, tx, taskProperties).unsold();
        assertEquals("NOT_COMPLETED", status(c));
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.staff_task where task_type = 'RELIST_INQUIRY' and ref_id = ? and status = 'OPEN'",
                Integer.class, id(c)));
        consignments.declineRelist(seller, c); // AT-17: hoàn phí một lần; Premium giữ 20% phí kiểm định
        assertEquals(0, new BigDecimal("900200").compareTo(wallet()));
        assertEquals("CLOSED", status(c));
        assertEquals(0, jdbc.queryForObject("select count(*) from ops.staff_task where task_type = 'RELIST_INQUIRY' and ref_id = ? and status = 'OPEN'",
                Integer.class, id(c)));
    }
}
