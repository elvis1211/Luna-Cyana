package com.nexus.backend.admin;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.admin.FeeScheduleService.TierInput;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.payment.service.VnpayIpnRouter;
import com.nexus.backend.staffops.consignment.ConsignmentService;
import com.nexus.backend.staffops.consignment.StaffConsignmentService;
import com.nexus.backend.staffops.session.AuctionCancelService;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** Backend các trang Admin v0.8: biểu phí, can thiệp, tác vụ nền, webhook, thanh toán của người thắng. */
@SpringBootTest
@Transactional
class AdminV08IntegrationTest {

    @Autowired FeeScheduleService fees;
    @Autowired ConsignmentService consignments;
    @Autowired StaffConsignmentService staffConsignments;
    @Autowired AuctionCancelService cancels;
    @Autowired AdminInterventionController interventions;
    @Autowired JobMonitor jobs;
    @Autowired VnpayIpnRouter router;
    @Autowired AdminWebhookController webhooks;
    @Autowired AdminWinnerPaymentController winners;
    @Autowired JdbcTemplate jdbc;

    long admin;
    long seller;
    long staff;

    @BeforeEach
    void users() {
        for (String role : List.of("BUYER", "SELLER", "ADMIN")) {
            jdbc.update("insert into identity.role (role_name) values (?) on conflict (role_name) do nothing", role);
        }
        // Bản biểu phí có sẵn trên DB dùng chung (nếu có) không được ảnh hưởng: test chạy trong transaction và rollback
        jdbc.update("delete from ops.fee_schedule_tier");
        jdbc.update("delete from ops.fee_schedule");
        admin = user("ADMIN");
        seller = user("SELLER");
        staff = user("STAFF", "AUCTION");
    }

    private long user(String role, String... groups) {
        String name = "zq-ad-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        for (String g : groups) {
            jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, ?)", id, g);
        }
        return id;
    }

    // ------------------------------------------------------------------ biểu phí

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> draftTiers(Map<String, Object> overview) {
        return (List<Map<String, Object>>) ((Map<String, Object>) overview.get("draft")).get("tiers");
    }

    @Test
    void feeScheduleDraftPublishAndProposalKeepsVersion() {
        Map<String, Object> o = fees.overview();
        assertNull(o.get("active"));
        assertNotNull(o.get("config_default"), "config fees in use until Admin publishes");
        assertEquals(0, new BigDecimal("199000").compareTo(fees.quote("ONLINE", new BigDecimal("10000000")).fee()));

        // Thêm bậc mới: bản nháp copy 3 bậc cấu hình + bậc mới (chồng dải) → áp dụng bị chặn
        o = fees.addTier(admin, new TierInput("Trên 100 triệu", new BigDecimal("100000000"), null, new BigDecimal("399000"),
                new BigDecimal("1499000"), null));
        assertEquals(4, draftTiers(o).size());
        ApiException overlap = assertThrows(ApiException.class, () -> fees.publish(admin, "Thêm bậc"));
        assertTrue(overlap.getMessage().contains("upper bound") || overlap.getMessage().contains("overlap"), overlap.getMessage());

        // Sửa bậc 3 thành 20-100 triệu rồi áp dụng
        String tier3 = (String) draftTiers(o).get(2).get("tier_id");
        fees.updateTier(admin, tier3, new TierInput("20 đến dưới 100 triệu", new BigDecimal("20000000"), new BigDecimal("100000000"),
                new BigDecimal("299000"), new BigDecimal("999000"), null));
        assertThrows(ApiException.class, () -> fees.publish(admin, " "), "note required");
        o = fees.publish(admin, "Thêm bậc trên 100 triệu");
        assertNull(o.get("draft"));
        assertEquals("v1", ((Map<?, ?>) o.get("active")).get("version"));

        FeeScheduleService.Quote q = fees.quote("PREMIUM", new BigDecimal("150000000"));
        assertEquals("TIER_4", q.tier());
        assertEquals(0, new BigDecimal("1499000").compareTo(q.fee()));
        assertEquals(1, q.version());

        // Báo giá lưu phiên bản biểu phí
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        long wh = jdbc.queryForObject("insert into catalog.warehouse (warehouse_name, warehouse_address) values (?, 'T') returning warehouse_id",
                Long.class, "ad-" + UUID.randomUUID());
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel, product_condition, description)
                values (?, ?, 150000000, 'ACTIVE', 'APPROVED', 'CONSIGNMENT', 'Like new', 'A luxury watch in very good condition') returning product_id""",
                Long.class, category, "ad-" + UUID.randomUUID());
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)", seller, wh, product);
        String c = (String) consignments.create(seller, PublicId.format(PublicId.PRODUCT, product), "PREMIUM", null).get("consignment_id");
        long cid = PublicId.parse("CSG", c);
        jdbc.update("update ops.staff_task set status = 'IN_PROGRESS', assignee_id = ?, claimed_at = now() where task_type = 'CONSIGNMENT_REQUEST' and ref_id = ?",
                staff, cid);
        staffConsignments.propose(staff, c, new HashMap<>(Map.of("opening_bid", 100000000, "estimate_low", 140000000,
                "estimate_high", 160000000, "reserve_price", 130000000, "bid_increment", 5000000)));
        Map<String, Object> p = jdbc.queryForMap("select service_fee, fee_schedule_version, market_value_tier from ops.consignment_proposal where consignment_id = ?", cid);
        assertEquals(0, new BigDecimal("1499000").compareTo((BigDecimal) p.get("service_fee")));
        assertEquals(1, p.get("fee_schedule_version"));
        assertEquals("TIER_4", p.get("market_value_tier"));

        // Bản nháp kế tiếp copy từ bản đang áp dụng (4 bậc) rồi bỏ nháp
        o = fees.addTier(admin, new TierInput("tạm", new BigDecimal("500000000"), null, BigDecimal.ONE, BigDecimal.ONE, null));
        assertEquals(5, draftTiers(o).size());
        o = fees.discardDraft();
        assertNull(o.get("draft"));
    }

    // ------------------------------------------------------------------ can thiệp

    @Test
    void interventionsWrapPendingAuctionCancellations() {
        long buyer = user("BUYER");
        long product = jdbc.queryForObject("insert into catalog.product (category_id, product_name, price) values ((select min(category_id) from catalog.category), ?, 80000000) returning product_id",
                Long.class, "ad-" + UUID.randomUUID());
        long auction = jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, reserve_price, status)
                values (?, now() - interval '1 hour', now() + interval '1 day', 100000, 40000000, 80000000, 'ACTIVE') returning auction_id""", Long.class, product);
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 0, 8000000)", buyer);
        jdbc.update("insert into auction.auction_deposit (auction_id, user_id, required_amount, status, paid_at) values (?, ?, 8000000, 'LOCKED', now())", auction, buyer);
        jdbc.update("insert into trading.bid (user_id, auction_id, bid_amount, status) values (?, ?, 40000000, 'VALID')", buyer, auction);
        cancels.request(staff, false, PublicId.format(PublicId.AUCTION, auction), "Nghi hàng giả", List.of("https://ex.test/a.pdf"));

        assertTrue(((Number) interventions.summary().get("pending_cancellations")).longValue() >= 1);
        @SuppressWarnings("unchecked")
        Map<String, Object> e = ((List<Map<String, Object>>) interventions.list(null).get("data")).stream()
                .filter(x -> PublicId.format(PublicId.AUCTION, auction).equals(x.get("auction_id"))).findFirst().orElseThrow();
        assertEquals(0, new BigDecimal("8000000").compareTo((BigDecimal) e.get("deposit_refund_total")));
        assertEquals(1L, ((Number) e.get("bidder_count")).longValue());
        assertEquals("PDF", ((Map<?, ?>) ((List<?>) e.get("evidence")).get(0)).get("type"));
    }

    // ------------------------------------------------------------------ tác vụ nền

    @Test
    void jobMonitorListsScheduledJobsAndRecordsRuns() {
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> list = (List<Map<String, Object>>) jobs.list().get("jobs");
        // Job tắt bằng cấu hình (vd. StaffWorkGenerator trong test) không có bean nên không hiện
        assertTrue(list.stream().anyMatch(j -> String.valueOf(j.get("handler")).startsWith("com.nexus.")), "discovers @Scheduled beans");
        jobs.record("TestJob.tick", "x.TestJob.tick", 12, null);
        jobs.record("TestJob.tick", "x.TestJob.tick", 5, new IllegalStateException("boom"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> runs = (List<Map<String, Object>>) jobs.runs("TestJob.tick").get("runs");
        assertEquals("FAILED", runs.get(0).get("status"));
        assertEquals("OK", runs.get(1).get("status"));
        assertEquals(30_000L, JobMonitor.parseMillis("30s"));
        assertEquals(3_600_000L, JobMonitor.parseMillis("3600000"));
        assertThrows(ApiException.class, () -> jobs.runs("Nope.none"));
    }

    // ------------------------------------------------------------------ webhook

    @Test
    void ipnIsLoggedAndOnlyFailedEventsReplay() {
        Map<String, String> bad = new HashMap<>(Map.of("vnp_TxnRef", "DSZZ" + UUID.randomUUID().toString().substring(0, 8),
                "vnp_Amount", "100", "vnp_SecureHash", "bad", "vnp_ResponseCode", "00", "vnp_TransactionStatus", "00"));
        router.handle(bad, "1.2.3.4");
        Map<String, Object> logged = jdbc.queryForMap("select * from ops.webhook_event where reference = ?", bad.get("vnp_TxnRef"));
        assertEquals("REJECTED", logged.get("result"));
        assertEquals(false, logged.get("signature_valid"));
        String id = "WHK-" + logged.get("event_id");
        assertThrows(ApiException.class, () -> router.replay(((Number) logged.get("event_id")).longValue()), "REJECTED is not replayable");

        jdbc.update("update ops.webhook_event set result = 'FAILED' where event_id = ?", logged.get("event_id"));
        Map<String, Object> replayed = router.replay(((Number) logged.get("event_id")).longValue());
        assertEquals("REJECTED", replayed.get("result"));
        assertEquals(2, jdbc.queryForObject("select attempts from ops.webhook_event where event_id = ?", Integer.class, logged.get("event_id")));

        Map<String, Object> page = webhooks.list(bad.get("vnp_TxnRef"), null, null, null, null, null);
        assertEquals(1, ((List<?>) page.get("data")).size());
        assertNotNull(webhooks.summary().get("total_24h"));
        assertNotNull(id);
    }

    // ------------------------------------------------------------------ người thắng

    @Test
    void winnerPaymentsShowsAwaitingThenPaid() {
        long buyer = user("BUYER");
        jdbc.update("insert into identity.profile (user_id, full_name) values (?, 'Nguyễn Hoàng Nam')", buyer);
        long product = jdbc.queryForObject("insert into catalog.product (category_id, product_name, price) values ((select min(category_id) from catalog.category), ?, 5000000) returning product_id",
                Long.class, "ad-" + UUID.randomUUID());
        long auction = jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, status, winner_id, hammer_price, closed_at)
                values (?, now() - interval '2 hours', now() - interval '1 hour', 100000, 3000000, 'ENDED', ?, 5000000, now() - interval '1 hour')
                returning auction_id""", Long.class, product, buyer);
        jdbc.update("insert into auction.auction_deposit (auction_id, user_id, required_amount, status, paid_at) values (?, ?, 500000, 'HELD', now())", auction, buyer);
        String aid = PublicId.format(PublicId.AUCTION, auction);
        Map<String, Object> d = winners.detail(aid);
        assertEquals("AWAITING_PAYMENT", d.get("status"));
        assertEquals(0, new BigDecimal("4500000").compareTo((BigDecimal) d.get("remaining_amount")));
        assertEquals("Nguyễn H. Nam", d.get("winner_display"));

        long address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, status)
                values (?, 'A', '0900000000', 'HCM', 'Q1', 'BN', '1', 'HOME', 'ACTIVE') returning address_id""", Long.class, buyer);
        long order = jdbc.queryForObject("""
                insert into commerce.orders (user_id, address_id, order_status, shipping_fee, tax, subtotal_amount, total_amount)
                values (?, ?, 'PAID', 0, 0, 5000000, 5000000) returning order_id""", Long.class, buyer, address);
        jdbc.update("insert into commerce.auction_settlement (auction_id, product_id, order_id) values (?, ?, ?)", auction, product, order);
        assertEquals("PAID", winners.detail(aid).get("status"));
        Map<String, Object> list = winners.list("PAID", aid, null, null);
        assertEquals(1, ((List<?>) list.get("data")).size());
    }
}
