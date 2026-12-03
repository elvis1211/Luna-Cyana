package com.nexus.backend.staffops;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import com.nexus.backend.task.service.StaffTaskService;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

/**
 * SCRUM-553..558 trên PostgreSQL local (rollback sau mỗi ca): phân quyền 200/403 theo nhóm, luồng ký gửi → lên lịch phiên,
 * khiếu nại → hàng hoàn → hoàn tiền, giải ngân, điều chỉnh tồn kho, thông báo chỉ của chính mình.
 * Job sinh việc không tự chạy trong test (initial-delay 1h), test gọi từng bước.
 */
@SpringBootTest(properties = {
        "app.ops.generator.enabled=true",
        "app.ops.generator.initial-delay=1h",
        "app.task.lease-check-interval-ms=3600000",
        "app.storage.image-dir=${java.io.tmpdir}/nexus-ops-test"})
@Transactional
@org.springframework.test.annotation.DirtiesContext(classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
class StaffOperationsIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter security;
    @Autowired JwtService jwt;
    @Autowired StaffTaskService tasks;
    @Autowired StaffWorkGenerator generator;
    @Autowired com.nexus.backend.staffops.warehouse.StaffWarehouseService warehouse;
    @Autowired com.nexus.backend.staffops.finance.StaffFinanceService finance;
    MockMvc mvc;

    @BeforeEach
    void setUp() {
        jdbc.update("insert into catalog.warehouse (warehouse_name, warehouse_address) select 'QA ops', 'QA' where not exists (select 1 from catalog.warehouse)");
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
    }

    // ------------------------------------------------------------------ helpers

    private long user(String role, String... groups) {
        String name = "zq-ops-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        for (String g : groups) {
            jdbc.update("insert into identity.staff_group_member (user_id, group_code) values (?, ?)", id, g);
        }
        return id;
    }

    /** Token mang đúng quyền nhóm trong DB (group_permission) như lúc đăng nhập thật */
    private Cookie staffToken(long userId, String group) {
        List<String> perms = jdbc.queryForList("""
                select p.code from identity.group_permission gp join identity.permission p on p.permission_id = gp.permission_id
                where gp.group_code = ?""", String.class, group);
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(userId, List.of("STAFF"), perms));
    }

    private Cookie token(long userId, String role) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(userId, List.of(role), List.of()));
    }

    private long product(long sellerId, String channel, BigDecimal price) {
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                values ((select min(category_id) from catalog.category), 'QA ops lot', ?, 'ACTIVE', 'APPROVED', ?) returning product_id""",
                Long.class, price, channel);
        jdbc.update("""
                insert into catalog.inventory (user_id, warehouse_id, product_id, sku, total_quantity)
                values (?, (select min(warehouse_id) from catalog.warehouse), ?, ?, 1)""", sellerId, product, "QA-" + product);
        return product;
    }

    private long activeTask(String refType, long refId) {
        return jdbc.queryForObject("""
                select task_id from ops.staff_task where ref_type = ? and ref_id = ? and status in ('OPEN', 'IN_PROGRESS')""",
                Long.class, refType, refId);
    }

    private long idOf(String publicId) {
        return Long.parseLong(publicId.replaceAll("\\D", ""));
    }

    /** Đơn đã giao của buyer cho sản phẩm của seller */
    private long deliveredOrder(long buyerId, long productId, BigDecimal price) {
        long address = jdbc.queryForObject("""
                insert into identity.user_address (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, status)
                values (?, 'QA Buyer', '0912345678', 'HCM', 'Q1', 'Ben Nghe', '1 Le Loi', 'HOME', 'ACTIVE') returning address_id""", Long.class, buyerId);
        long order = jdbc.queryForObject("""
                insert into commerce.orders (user_id, address_id, order_status, shipping_fee, tax, subtotal_amount, total_amount)
                values (?, ?, 'DELIVERED', 30000, 0, ?, ? + 30000) returning order_id""", Long.class, buyerId, address, price, price);
        jdbc.update("insert into trading.order_product (order_id, product_id, quantity, unit_price) values (?, ?, 1, ?)", order, productId, price);
        jdbc.update("""
                insert into logistics.shipment (order_id, warehouse_id, carrier_name, shipping_fee, status, delivered_at)
                values (?, (select min(warehouse_id) from catalog.warehouse), 'GHN', 30000, 'DELIVERED', now() - interval '1 day')""", order);
        return order;
    }

    // ------------------------------------------------------------------ phân quyền (AC: nhóm đúng 200, nhóm khác 403)

    @Test
    @DisplayName("Mỗi API đọc của 4 nhóm trả 200 cho nhóm đúng, 403 cho nhóm khác")
    void permissionMatrix() throws Exception {
        Map<String, List<String>> byGroup = Map.of(
                "AUCTION", List.of("/api/v1/staff/auction/consignment-queue", "/api/v1/staff/auction/sessions/setup", "/api/v1/staff/auction/sessions"),
                "OPERATIONS", List.of("/api/v1/staff/warehouse/dashboard", "/api/v1/staff/warehouse/inbound-orders",
                        "/api/v1/staff/warehouse/outbound-orders", "/api/v1/staff/warehouse/returns", "/api/v1/staff/warehouse/vault-items",
                        "/api/v1/staff/warehouse/adjustments"),
                "FINANCE", List.of("/api/v1/staff/finance/dashboard", "/api/v1/staff/payouts", "/api/v1/staff/cod/orders",
                        "/api/v1/staff/refunds/claims", "/api/v1/staff/reports/revenue?from=2026-11-01&to=2026-11-20",
                        "/api/v1/staff/payment-incidents"),
                "SUPPORT", List.of("/api/v1/staff/support/dashboard", "/api/v1/staff/complaints"));
        for (var entry : byGroup.entrySet()) {
            long own = user("STAFF", entry.getKey());
            Cookie ownToken = staffToken(own, entry.getKey());
            String other = entry.getKey().equals("REVIEW") ? "SUPPORT" : "REVIEW";
            long stranger = user("STAFF", other);
            Cookie otherToken = staffToken(stranger, other);
            for (String path : entry.getValue()) {
                mvc.perform(get(path).cookie(ownToken)).andExpect(status().isOk());
                mvc.perform(get(path).cookie(otherToken)).andExpect(status().isForbidden());
            }
        }
    }

    @Test
    @DisplayName("Quyền mới gán đúng nhóm: COMPLAINT.* → SUPPORT, REFUND.* + PAYMENT.RECONCILE → FINANCE, INVENTORY.ADJUST → OPERATIONS")
    void newPermissionsAssignedToGroups() {
        Map<String, String> expected = Map.of("COMPLAINT.VIEW", "SUPPORT", "COMPLAINT.HANDLE", "SUPPORT", "REFUND.VIEW", "FINANCE",
                "REFUND.CREATE", "FINANCE", "PAYMENT.RECONCILE", "FINANCE", "INVENTORY.ADJUST", "OPERATIONS");
        expected.forEach((code, group) -> assertEquals(List.of(group), jdbc.queryForList("""
                select gp.group_code from identity.group_permission gp join identity.permission p on p.permission_id = gp.permission_id
                where p.code = ?""", String.class, code), code));
    }

    // ------------------------------------------------------------------ rút Online sau khi trả phí (quyết định 22/11/2026)

    @Test
    @DisplayName("Online đã trả phí, chưa xếp lịch: rút được, giữ 20% phí, hoàn 80% vào ví; Starting dưới 100.000đ bị chặn")
    void onlineWithdrawAfterFeeKeepsTwentyPercent() throws Exception {
        long seller = user("SELLER");
        long appraiser = user("STAFF", "AUCTION");
        long product = product(seller, "CONSIGNMENT", new BigDecimal("10000000"));
        String body = mvc.perform(post("/api/v1/seller/consignments").cookie(token(seller, "SELLER")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"product_id\":\"PRD-" + product + "\",\"service_type\":\"ONLINE\",\"desired_reserve\":10000000}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String consignment = body.replaceAll(".*\"consignment_id\":\"(CSG-\\d+)\".*", "$1");
        tasks.claim(activeTask("CONSIGNMENT", idOf(consignment)), appraiser);
        Cookie auction = staffToken(appraiser, "AUCTION");
        // BR-AUC-01: Starting tối thiểu 100.000đ
        mvc.perform(post("/api/v1/staff/auction/consignments/" + consignment + "/proposal").cookie(auction).contentType(MediaType.APPLICATION_JSON)
                .content("{\"opening_bid\":90000,\"estimate_low\":8000000,\"estimate_high\":12000000,\"reserve_price\":9000000,\"bid_increment\":10000}"))
                .andExpect(status().isBadRequest());
        // BR-BID-03: Mua ngay phải cao hơn Reserve
        mvc.perform(post("/api/v1/staff/auction/consignments/" + consignment + "/proposal").cookie(auction).contentType(MediaType.APPLICATION_JSON)
                .content("{\"opening_bid\":6000000,\"estimate_low\":8000000,\"estimate_high\":12000000,\"reserve_price\":9000000,\"bid_increment\":300000,\"buy_now_price\":9000000}"))
                .andExpect(status().isBadRequest());
        // Giá thị trường 10 triệu: tier 2, phí Online 199.000đ
        mvc.perform(post("/api/v1/staff/auction/consignments/" + consignment + "/proposal").cookie(auction).contentType(MediaType.APPLICATION_JSON)
                .content("{\"opening_bid\":6000000,\"estimate_low\":8000000,\"estimate_high\":12000000,\"reserve_price\":9000000,\"bid_increment\":300000,\"buy_now_price\":15000000}"))
                .andExpect(status().isOk());
        String detail = mvc.perform(get("/api/v1/consignments/" + consignment).cookie(token(seller, "SELLER")))
                .andExpect(jsonPath("$.proposals[0].service_fee").value(199000))
                .andExpect(jsonPath("$.proposals[0].buy_now_price").value(15000000))
                .andReturn().getResponse().getContentAsString();
        String proposalId = detail.replaceAll(".*\"proposal_id\":\"(PRP-\\d+)\".*", "$1");
        mvc.perform(post("/api/v1/consignments/" + consignment + "/proposals/" + proposalId + "/accept").cookie(token(seller, "SELLER")))
                .andExpect(jsonPath("$.status").value("ACCEPTED"));
        jdbc.update("insert into commerce.wallet (user_id, balance) select ?, 0 where not exists (select 1 from commerce.wallet where user_id = ?)", seller, seller);
        jdbc.update("update commerce.wallet set balance = 199000 where user_id = ?", seller);
        mvc.perform(post("/api/v1/consignments/" + consignment + "/fee-payments").cookie(token(seller, "SELLER"))
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(jsonPath("$.consignment.status").value("FEE_PAID"))
                .andExpect(jsonPath("$.consignment.withdraw_policy.allowed").value(true))
                .andExpect(jsonPath("$.consignment.withdraw_policy.refund_amount").value(159200));
        mvc.perform(post("/api/v1/consignments/" + consignment + "/withdraw").cookie(token(seller, "SELLER")))
                .andExpect(jsonPath("$.status").value("WITHDRAWN"))
                .andExpect(jsonPath("$.fee_refund_amount").value(159200))
                .andExpect(jsonPath("$.fee_retained_amount").value(39800));
        assertEquals(0, new BigDecimal("159200").compareTo(
                jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, seller)));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id = t.wallet_id
                where w.user_id = ? and t.transaction_type = 'CONSIGNMENT_FEE_REFUND' and t.amount = 159200""", Integer.class, seller));
    }

    // ------------------------------------------------------------------ ký gửi → lên lịch phiên (SCRUM-553 AC-01, 554 AC-01/02)

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(booleans = {false, true})
    @DisplayName("Seller gửi ký gửi → task AUCTION → đề xuất → đồng ý → trả phí → xuất bản phiên SCHEDULED có Reserve và bước giá ≥ 5%")
    void consignmentToScheduledAuction(boolean belowReserveBid) throws Exception {
        long seller = user("SELLER");
        long appraiser = user("STAFF", "AUCTION");
        long product = product(seller, "CONSIGNMENT", new BigDecimal("5000000"));
        String body = mvc.perform(post("/api/v1/seller/consignments").cookie(token(seller, "SELLER")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"product_id\":\"PRD-" + product + "\",\"service_type\":\"ONLINE\",\"desired_reserve\":3500000}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("SUBMITTED"))
                .andReturn().getResponse().getContentAsString();
        String consignment = body.replaceAll(".*\"consignment_id\":\"(CSG-\\d+)\".*", "$1");
        long cid = idOf(consignment);
        // Task sinh từ nghiệp vụ thật, vào đúng hàng AUCTION
        long task = activeTask("CONSIGNMENT", cid);
        assertEquals("AUCTION", jdbc.queryForObject("select queue from ops.staff_task where task_id = ?", String.class, task));
        // Chưa nhận task thì không được quyết định
        Cookie auction = staffToken(appraiser, "AUCTION");
        String proposal = "{\"opening_bid\":3000000,\"estimate_low\":4000000,\"estimate_high\":6000000,\"reserve_price\":3500000,\"bid_increment\":150000}";
        mvc.perform(post("/api/v1/staff/auction/consignments/" + consignment + "/proposal").cookie(auction)
                .contentType(MediaType.APPLICATION_JSON).content(proposal)).andExpect(status().isConflict());
        tasks.claim(task, appraiser);
        // Reserve dưới giá khởi điểm bị chặn (BR-AUC-01)
        mvc.perform(post("/api/v1/staff/auction/consignments/" + consignment + "/proposal").cookie(auction).contentType(MediaType.APPLICATION_JSON)
                .content(proposal.replace("\"reserve_price\":3500000", "\"reserve_price\":1000000"))).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/staff/auction/consignments/" + consignment + "/proposal").cookie(auction)
                        .contentType(MediaType.APPLICATION_JSON).content(proposal))
                .andExpect(status().isOk()).andExpect(jsonPath("$.outcome.type").value("PROPOSED"));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit.audit_log where action = 'PROPOSAL_CREATED' and target_id = ?",
                Integer.class, consignment));
        String detail = mvc.perform(get("/api/v1/consignments/" + consignment).cookie(token(seller, "SELLER")))
                .andExpect(jsonPath("$.status").value("PROPOSED")).andReturn().getResponse().getContentAsString();
        String proposalId = detail.replaceAll(".*\"proposal_id\":\"(PRP-\\d+)\".*", "$1");
        mvc.perform(post("/api/v1/consignments/" + consignment + "/proposals/" + proposalId + "/accept").cookie(token(seller, "SELLER")))
                .andExpect(jsonPath("$.status").value("ACCEPTED"));
        // v0.8 BR-FEE-03: giá thị trường 5 triệu là tier 2, phí Online 199.000đ trừ vào ví Seller
        jdbc.update("""
                insert into commerce.wallet (user_id, balance) select ?, 500000
                where not exists (select 1 from commerce.wallet where user_id = ?)""", seller, seller);
        jdbc.update("update commerce.wallet set balance = 500000 where user_id = ?", seller);
        mvc.perform(post("/api/v1/consignments/" + consignment + "/fee-payments").cookie(token(seller, "SELLER"))
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(jsonPath("$.consignment.status").value("FEE_PAID"));
        assertEquals(0, new BigDecimal("301000").compareTo(
                jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, seller)));
        // Lô đủ điều kiện, xuất bản phiên
        mvc.perform(get("/api/v1/staff/auction/sessions/setup").cookie(auction))
                .andExpect(jsonPath("$.eligible_lots[?(@.consignment_id == '" + consignment + "')]").exists());
        String start = OffsetDateTime.now().plusDays(2).withNano(0).toString();
        String end = OffsetDateTime.now().plusDays(4).withNano(0).toString();
        mvc.perform(post("/api/v1/staff/auction/sessions").cookie(auction).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"QA phiên\",\"starts_at\":\"" + start + "\",\"ends_at\":\"" + end + "\",\"lot_ids\":[\"" + consignment + "\"]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("SCHEDULED"));
        Map<String, Object> a = jdbc.queryForMap("""
                select a.status, a.start_price, a.reserve_price, a.bid_increment_percent from auction.auction a
                join ops.consignment c on c.auction_id = a.auction_id where c.consignment_id = ?""", cid);
        assertEquals("SCHEDULED", a.get("status"));
        assertEquals(0, new BigDecimal("3000000").compareTo((BigDecimal) a.get("start_price")));
        assertEquals(0, new BigDecimal("3500000").compareTo((BigDecimal) a.get("reserve_price")));
        assertTrue(((BigDecimal) a.get("bid_increment_percent")).compareTo(new BigDecimal("5")) >= 0);
        assertEquals("SCHEDULED", jdbc.queryForObject("select status from ops.consignment where consignment_id = ?", String.class, cid));
        // Giám sát chỉ đọc
        mvc.perform(get("/api/v1/staff/auctions/AUC-" + jdbc.queryForObject("select auction_id from ops.consignment where consignment_id = ?", Long.class, cid)
                + "/monitor").cookie(auction)).andExpect(status().isOk()).andExpect(jsonPath("$.read_only").value(true));
        // Actual session-published auction reaches UNSOLD through the real close service.
        long auctionId = jdbc.queryForObject("select auction_id from ops.consignment where consignment_id = ?", Long.class, cid);
        if (belowReserveBid) {
            long bidder = user("BUYER");
            jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount,bid_time,status,is_auto_bid) values (?,?,3000000,now(),'VALID',false)", bidder, auctionId);
        }
        jdbc.update("update auction.auction set status = 'ACTIVE', start_time = now() - interval '2 days', end_time = now() - interval '1 day' where auction_id = ?", auctionId);
        assertTrue(context.getBean(com.nexus.backend.auction.service.AuctionCloseService.class).close(auctionId));
        context.getBean(jakarta.persistence.EntityManager.class).flush();
        assertEquals("UNSOLD", jdbc.queryForObject("select status from auction.auction where auction_id = ?", String.class, auctionId));
        generator.unsold();
        generator.unsold();
        assertEquals("UNSOLD", jdbc.queryForObject("select status from ops.consignment where consignment_id = ?", String.class, cid));
        assertEquals(1, jdbc.queryForObject("select count(*) from ops.staff_task where ref_type = 'CONSIGNMENT' and ref_id = ? and task_type = 'RELIST_INQUIRY'", Integer.class, cid));
    }

    @Test
    @DisplayName("Ký gửi Premium trả phí → đơn gửi kho + task OPERATIONS; nhận kiện cần 4 ảnh và giữ task")
    void premiumConsignmentCreatesInboundTask() throws Exception {
        long seller = user("SELLER");
        long appraiser = user("STAFF", "AUCTION");
        long keeper = user("STAFF", "OPERATIONS");
        long product = product(seller, "CONSIGNMENT", new BigDecimal("2000000"));
        long cid = jdbc.queryForObject("insert into ops.consignment (product_id, seller_id, service_type, status) values (?, ?, 'PREMIUM', 'ACCEPTED') returning consignment_id",
                Long.class, product, seller);
        jdbc.update("""
                insert into ops.consignment_proposal (consignment_id, version, market_value_tier, assessed_market_value, starting_price, reserve_price,
                    estimate_low, estimate_high, bid_increment, status, created_by)
                values (?, 1, 'TIER_1', 2000000, 1200000, 1500000, 1800000, 2200000, 60000, 'ACCEPTED', ?)""", cid, appraiser);
        mvc.perform(post("/api/v1/consignments/CSG-" + cid + "/fee-payments").cookie(token(seller, "SELLER")))
                .andExpect(jsonPath("$.consignment.status").value("INBOUND_CREATED"));
        long inbound = jdbc.queryForObject("select inbound_id from ops.inbound_order where consignment_id = ?", Long.class, cid);
        long task = activeTask("INBOUND", inbound);
        assertEquals("OPERATIONS", jdbc.queryForObject("select queue from ops.staff_task where task_id = ?", String.class, task));
        Cookie ops = staffToken(keeper, "OPERATIONS");
        tasks.claim(task, keeper);
        MockMultipartFile jpg = new MockMultipartFile("photo_front", "f.jpg", "image/jpeg", new byte[] {1, 2, 3});
        mvc.perform(multipart("/api/v1/staff/warehouse/inbound-orders/INB-" + inbound + "/receive").file(jpg).cookie(ops)
                .param("measured_weight_kg", "1.2").param("box_intact", "true").param("seal_intact", "true").param("location_id", "WH-1"))
                .andExpect(status().isBadRequest());
        mvc.perform(multipart("/api/v1/staff/warehouse/inbound-orders/INB-" + inbound + "/receive").cookie(ops)
                        .file(new MockMultipartFile("photo_front", "f.jpg", "image/jpeg", new byte[] {1}))
                        .file(new MockMultipartFile("photo_seal", "s.jpg", "image/jpeg", new byte[] {1}))
                        .file(new MockMultipartFile("photo_back", "b.jpg", "image/jpeg", new byte[] {1}))
                        .file(new MockMultipartFile("photo_item", "i.jpg", "image/jpeg", new byte[] {1}))
                        .param("measured_weight_kg", "1.2").param("box_intact", "true").param("seal_intact", "true").param("location_id", "WH-1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.receipt").exists());
        assertEquals("RECEIVED", jdbc.queryForObject("select status from ops.consignment where consignment_id = ?", String.class, cid));
        assertEquals(1, jdbc.queryForObject("select count(*) from audit.audit_log where action = 'INBOUND_RECEIVED' and target_id = ?",
                Integer.class, "INB-" + String.format("%03d", inbound)));
        // Điều chỉnh giá trị có hiệu lực ngay (không duyệt kép), approve trả 409
        String adj = mvc.perform(multipart("/api/v1/staff/warehouse/adjustments").cookie(ops)
                        .file(new MockMultipartFile("evidence", "e.jpg", "image/jpeg", new byte[] {1}))
                        .param("item_id", "ITM-" + jdbc.queryForObject("select inventory_id from catalog.inventory where product_id = ?", Long.class, product))
                        .param("type", "DECREASE").param("amount", "200000").param("direction", "DECREASE").param("reason", "Trầy xước khi kiểm kê"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("APPROVED")).andReturn().getResponse().getContentAsString();
        assertEquals(0, new BigDecimal("1800000").compareTo(jdbc.queryForObject("select insured_value from catalog.inventory where product_id = ?",
                BigDecimal.class, product)));
        String adjId = adj.replaceAll(".*\"adjustment_id\":\"(ADJ-\\d+)\".*", "$1");
        mvc.perform(post("/api/v1/staff/warehouse/adjustments/" + adjId + "/approve").cookie(ops)).andExpect(status().isConflict());
    }

    // ------------------------------------------------------------------ khiếu nại → hàng hoàn → hoàn tiền (SCRUM-557, 555, 556)

    @Test
    @DisplayName("Buyer khiếu nại → SUPPORT chấp nhận → kho nghiệm thu → FINANCE hoàn tiền vào ví một lần")
    void complaintToRefund() throws Exception {
        long seller = user("SELLER");
        long buyer = user("BUYER");
        long support = user("STAFF", "SUPPORT");
        long keeper = user("STAFF", "OPERATIONS");
        long finance = user("STAFF", "FINANCE");
        long product = product(seller, "DIRECT_SALE", new BigDecimal("900000"));
        long order = deliveredOrder(buyer, product, new BigDecimal("900000"));
        mvc.perform(multipart("/api/v1/buyer/complaints").cookie(token(buyer, "BUYER"))
                        .file(new MockMultipartFile("evidence", "e.jpg", "image/jpeg", new byte[] {1}))
                        .param("order_id", "ORD-" + order).param("product_id", "PRD-" + product).param("reason", "DAMAGED")
                        .param("statement", "Mặt kính bị nứt ngay khi mở hộp nhận hàng"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("NEW"));
        long cid = jdbc.queryForObject("select complaint_id from ops.complaint where order_id = ?", Long.class, order);
        long task = activeTask("COMPLAINT", cid);
        assertEquals("SUPPORT", jdbc.queryForObject("select queue from ops.staff_task where task_id = ?", String.class, task));
        Cookie sup = staffToken(support, "SUPPORT");
        tasks.claim(task, support);
        mvc.perform(post("/api/v1/staff/complaints/CMP-" + cid + "/accept").cookie(sup).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"Ảnh cho thấy hư hỏng khi vận chuyển\",\"damage_cause\":\"TRANSPORT\"}"))
                .andExpect(jsonPath("$.status").value("AWAITING_RETURN")).andExpect(jsonPath("$.shipment.tracking_code").exists());
        Cookie ops = staffToken(keeper, "OPERATIONS");
        String tag = jdbc.queryForObject("select expected_tag from ops.return_package where complaint_id = ?", String.class, cid);
        mvc.perform(post("/api/v1/staff/warehouse/returns/CMP-" + cid + "/arrive").cookie(ops)).andExpect(jsonPath("$.stage").value("INSPECTING"));
        mvc.perform(post("/api/v1/staff/warehouse/returns/CMP-" + cid + "/verify-tag").cookie(ops).contentType(MediaType.APPLICATION_JSON)
                .content("{\"tag_code\":\"" + tag + "\"}")).andExpect(jsonPath("$.match").value(true));
        mvc.perform(multipart("/api/v1/staff/warehouse/returns/CMP-" + cid + "/accept").cookie(ops)
                        .file(new MockMultipartFile("video", "v.webm", "video/webm", new byte[] {1}))
                        .param("resolution", "RETURNED_TO_SELLER").param("packaging_ok", "true").param("tag_code", tag)
                        .param("wear_matches_original", "true").param("note", "Đúng hiện vật"))
                .andExpect(jsonPath("$.stage").value("COMPLETED"));
        Cookie fin = staffToken(finance, "FINANCE");
        mvc.perform(get("/api/v1/staff/refunds/claims").cookie(fin)).andExpect(jsonPath("$[?(@.claim_id == 'CMP-" + String.format("%03d", cid) + "')]").exists());
        long refundTask = jdbc.queryForObject("select task_id from ops.staff_task where task_type='REFUND_APPROVAL' and ref_type='COMPLAINT' and ref_id=? and status='OPEN'", Long.class, cid);
        assertEquals("FINANCE", jdbc.queryForObject("select queue from ops.staff_task where task_id=?", String.class, refundTask));
        tasks.claim(refundTask, finance);
        mvc.perform(post("/api/v1/staff/refunds").cookie(fin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"claim_id\":\"CMP-" + cid + "\",\"amount\":930000,\"note\":\"Hoàn giá + phí ship\"}")).andExpect(status().isCreated());
        assertEquals(0, new BigDecimal("930000").compareTo(jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, buyer)));
        assertEquals("REFUNDED", jdbc.queryForObject("select status from ops.complaint where complaint_id = ?", String.class, cid));
        // Hoàn lần hai bị chặn
        mvc.perform(post("/api/v1/staff/refunds").cookie(fin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"claim_id\":\"CMP-" + cid + "\",\"amount\":930000}")).andExpect(status().isConflict());
    }

    // ------------------------------------------------------------------ giải ngân (SCRUM-556 AC-01)

    @Test
    @DisplayName("Đơn đã giao → khoản giải ngân; qua thời gian giữ tiền → ELIGIBLE + task FINANCE; giải ngân cộng ví một lần")
    void payoutLifecycle() throws Exception {
        long seller = user("SELLER");
        long buyer = user("BUYER");
        long finance = user("STAFF", "FINANCE");
        long product = product(seller, "DIRECT_SALE", new BigDecimal("1000000"));
        long order = deliveredOrder(buyer, product, new BigDecimal("1000000"));
        generator.payouts();
        Map<String, Object> p = jdbc.queryForMap("select payout_id, status, platform_fee, net_amount from commerce.payout where order_id = ?", order);
        assertEquals("NOT_ELIGIBLE", p.get("status"));
        assertEquals(0, new BigDecimal("60000").compareTo((BigDecimal) p.get("platform_fee")));
        long payout = ((Number) p.get("payout_id")).longValue();
        jdbc.update("update commerce.payout set eligible_at = now() - interval '1 minute' where payout_id = ?", payout);
        generator.payouts();
        assertEquals("ELIGIBLE", jdbc.queryForObject("select status from commerce.payout where payout_id = ?", String.class, payout));
        assertEquals("FINANCE", jdbc.queryForObject("select queue from ops.staff_task where task_id = ?", String.class, activeTask("PAYOUT", payout)));
        Cookie fin = staffToken(finance, "FINANCE");
        mvc.perform(post("/api/v1/staff/payouts/PAY-" + payout + "/propose").cookie(fin)).andExpect(jsonPath("$.status").value("RELEASED"));
        mvc.perform(post("/api/v1/staff/payouts/PAY-" + payout + "/propose").cookie(fin)).andExpect(status().isConflict());
        assertEquals(0, new BigDecimal("940000").compareTo(jdbc.queryForObject("select balance from commerce.wallet where user_id = ?", BigDecimal.class, seller)));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id = t.wallet_id
                where w.user_id = ? and t.transaction_type = 'PAYOUT'""", Integer.class, seller));
        mvc.perform(post("/api/v1/staff/payouts/PAY-" + payout + "/approve").cookie(fin)).andExpect(status().isConflict());
    }

    // ------------------------------------------------------------------ thông báo (SCRUM-558)

    @Test
    @DisplayName("Thông báo sinh từ task bị giao lại; Staff chỉ thấy và đánh dấu đã đọc thông báo của mình")
    void notificationsAreOwnOnly() throws Exception {
        long staff = user("STAFF", "REVIEW");
        long other = user("STAFF", "REVIEW");
        long admin = user("ADMIN");
        jdbc.update("""
                insert into audit.audit_log (actor_id, action, target_type, target_id, reason, before_data, after_data, created_at)
                values (?, 'TASK_REASSIGNED', 'TASK', 'TSK-999', 'Cân tải', '{"status":"OPEN"}'::jsonb, ?::jsonb, now())""",
                admin, "{\"assignee_id\":\"USR-" + String.format("%03d", staff) + "\"}");
        generator.notifications();
        generator.notifications(); // chạy lặp không tạo trùng
        String body = mvc.perform(get("/api/v1/staff/notifications").cookie(staffToken(staff, "REVIEW")))
                .andExpect(jsonPath("$.unread_count").value(1)).andExpect(jsonPath("$.data[0].kind").value("TASK_ASSIGNED"))
                .andReturn().getResponse().getContentAsString();
        String id = body.replaceAll(".*\"notification_id\":\"(NTF-\\d+)\".*", "$1");
        assertNotNull(id);
        mvc.perform(get("/api/v1/staff/notifications").cookie(staffToken(other, "REVIEW"))).andExpect(jsonPath("$.unread_count").value(0));
        mvc.perform(post("/api/v1/staff/notifications/" + id + "/read").cookie(staffToken(other, "REVIEW"))).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/staff/notifications/" + id + "/read").cookie(staffToken(staff, "REVIEW")))
                .andExpect(jsonPath("$.unread_count").value(0));
        mvc.perform(get("/api/v1/staff/notifications").cookie(token(user("BUYER"), "BUYER"))).andExpect(status().isForbidden());
    }

    @Test
    void ghnDemoDeliveredMovesHandedOverAuctionOrderToDeliveredWithShipmentDate() {
        long ops = user("STAFF", "OPERATIONS");
        long buyer = user("BUYER");
        long seller = user("SELLER");
        long product = product(seller, "CONSIGNMENT", new BigDecimal("500000"));
        long order = deliveredOrder(buyer, product, new BigDecimal("500000"));
        jdbc.update("update commerce.orders set order_status = 'SHIPPING' where order_id = ?", order);
        jdbc.update("delete from logistics.shipment where order_id = ?", order); // đơn đặt khi GHN chưa cấu hình: chưa có dòng vận chuyển
        long outbound = jdbc.queryForObject("insert into ops.outbound_package (order_id, status, seal_code) values (?, 'READY', 'SL-T1') returning outbound_id",
                Long.class, order);
        String pid = com.nexus.backend.staffops.common.Ops.id(com.nexus.backend.staffops.common.Ops.OUTBOUND, outbound);

        assertThrows(com.nexus.backend.common.exception.ApiException.class, () -> warehouse.outboundDelivered(ops, pid), "chưa bàn giao GHN");
        jdbc.update("update ops.outbound_package set status = 'HANDED_OVER', handed_over_at = now() where outbound_id = ?", outbound);

        warehouse.outboundDelivered(ops, pid);

        assertEquals("DELIVERED", jdbc.queryForObject("select order_status from commerce.orders where order_id = ?", String.class, order));
        assertEquals(1, jdbc.queryForObject("select count(*) from logistics.shipment where order_id = ? and delivered_at is not null", Integer.class, order));
        assertThrows(com.nexus.backend.common.exception.ApiException.class, () -> warehouse.outboundDelivered(ops, pid), "đã giao rồi");
    }

    @Test
    @SuppressWarnings("unchecked")
    void payoutDetailListsSoldItemsAndSplitsDirectSaleFee() {
        long fin = user("STAFF", "FINANCE");
        long buyer = user("BUYER");
        long seller = user("SELLER");
        long product = product(seller, "DIRECT_SALE", new BigDecimal("500000"));
        long order = deliveredOrder(buyer, product, new BigDecimal("500000"));
        long payout = jdbc.queryForObject("""
                insert into commerce.payout (order_id, seller_id, source, product_name, gross_amount, commission_rate, platform_fee, net_amount,
                    payment_method, delivered_at, eligible_at, status)
                values (?, ?, 'DIRECT_SALE', 'QA ops lot', 500000, 0.06, 33000, 467000, 'WALLET', now() - interval '1 day', now() + interval '6 days',
                        'NOT_ELIGIBLE') returning payout_id""", Long.class, order, seller);

        Map<String, Object> d = finance.payout(fin, com.nexus.backend.staffops.common.Ops.id(com.nexus.backend.staffops.common.Ops.PAYOUT, payout));

        List<Map<String, Object>> lines = (List<Map<String, Object>>) d.get("lines");
        assertEquals(1, lines.size());
        assertEquals("Giá niêm yết", lines.get(0).get("price_kind"));
        assertEquals(0, new BigDecimal("500000").compareTo((BigDecimal) lines.get(0).get("amount")));
        List<Map<String, Object>> fees = (List<Map<String, Object>>) d.get("fees");
        assertEquals(2, fees.size(), "6% tiền hàng + phí cố định mỗi đơn, không gộp thành 'hoa hồng 6%'");
        assertEquals(0, new BigDecimal("30000").compareTo((BigDecimal) fees.get(0).get("amount")));
        assertEquals(0, new BigDecimal("3000").compareTo((BigDecimal) fees.get(1).get("amount")));
    }
}
