package com.nexus.backend.staffops.session;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** Sửa phiên đã lên lịch (giữ đúng thông tin phiên) và bản nháp hiện trong danh sách phiên. */
@SpringBootTest
@Transactional
class SessionEditIntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired StaffSessionService sessions;
    @Autowired com.nexus.backend.auction.service.AuctionQueryService auctions;

    private long staff;
    private long seller;

    @BeforeEach
    void setUp() {
        jdbc.update("insert into catalog.warehouse (warehouse_name, warehouse_address) select 'QA sessions', 'QA' where not exists (select 1 from catalog.warehouse)");
        staff = user("STAFF");
        seller = user("SELLER");
    }

    private long user(String role) {
        String name = "zq-ses-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        return id;
    }

    /** Hồ sơ Premium đã nhập kho (VERIFIED) có báo giá đã đồng ý: đủ điều kiện xếp phiên */
    private String lot() {
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status, sales_channel)
                values ((select min(category_id) from catalog.category), ?, 2000000, 'ACTIVE', 'APPROVED', 'CONSIGNMENT') returning product_id""",
                Long.class, "QA session lot " + UUID.randomUUID());
        jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, (select min(warehouse_id) from catalog.warehouse), ?, 1)",
                seller, product);
        long cid = jdbc.queryForObject("insert into ops.consignment (product_id, seller_id, service_type, status) values (?, ?, 'PREMIUM', 'VERIFIED') returning consignment_id",
                Long.class, product, seller);
        jdbc.update("""
                insert into ops.consignment_proposal (consignment_id, version, market_value_tier, assessed_market_value, starting_price, reserve_price,
                    estimate_low, estimate_high, bid_increment, status, created_by)
                values (?, 1, 'TIER_1', 2000000, 1200000, 1500000, 1800000, 2200000, 60000, 'ACCEPTED', ?)""", cid, staff);
        return PublicId.format(PublicId.CONSIGNMENT, cid);
    }

    private static long num(String publicId) {
        return Long.parseLong(publicId.replaceAll("\\D", ""));
    }

    private Map<String, Object> body(String name, OffsetDateTime start, List<String> lots) {
        Map<String, Object> b = new HashMap<>();
        b.put("name", name);
        b.put("categories", List.of("Đồng hồ"));
        b.put("starts_at", start.toString());
        b.put("ends_at", start.plusDays(2).toString());
        b.put("lot_ids", lots);
        return b;
    }

    private String status(String consignment) {
        return jdbc.queryForObject("select status from ops.consignment where consignment_id = ?", String.class, num(consignment));
    }

    @Test
    @DisplayName("AUC-01: hồ sơ có task do đồng nghiệp đang giữ thì người khác không lên lịch được; người giữ task lên lịch được")
    void onlyTaskHolderCanScheduleTheLot() {
        String lot = lot();
        long holder = user("STAFF");
        jdbc.update("""
                insert into ops.staff_task (task_type, queue, ref_type, ref_id, status, assignee_id, claimed_at, lease_expires_at)
                values ('CONSIGNMENT_REQUEST', 'AUCTION', 'CONSIGNMENT', ?, 'IN_PROGRESS', ?, now(), now() + interval '1 hour')""", num(lot), holder);
        OffsetDateTime start = OffsetDateTime.now().plusDays(5).withNano(0);
        com.nexus.backend.common.exception.ApiException ex = org.junit.jupiter.api.Assertions.assertThrows(
                com.nexus.backend.common.exception.ApiException.class, () -> sessions.publish(staff, body("Phiên của B", start, List.of(lot))));
        assertEquals(org.springframework.http.HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("IN_PROGRESS", jdbc.queryForObject(
                "select status from ops.staff_task where ref_type = 'CONSIGNMENT' and ref_id = ?", String.class, num(lot)), "task của A không bị đóng");
        sessions.publish(holder, body("Phiên của A", start, List.of(lot)));
        assertEquals("SCHEDULED", status(lot));
    }

    @Test
    @DisplayName("UI-01: phiên mà mọi lô đều UNSOLD nằm ở tab Đã kết thúc, không còn ở Sắp mở")
    void sessionWithOnlyUnsoldLotsIsEnded() {
        String lot = lot();
        OffsetDateTime start = OffsetDateTime.now().plusDays(5).withNano(0);
        String session = (String) sessions.publish(staff, body("Phiên không bán được", start, List.of(lot))).get("session_id");
        jdbc.update("""
                update auction.auction set status = 'UNSOLD', start_time = now() - interval '2 days', end_time = now() - interval '1 day',
                       closed_at = now() - interval '1 day' where session_id = ?""", num(session));
        jdbc.update("update ops.auction_session set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day' where session_id = ?", num(session));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> ended = (List<Map<String, Object>>) sessions.list(staff, "ENDED", null, null, null, null, 1, 50).get("data");
        assertTrue(ended.stream().anyMatch(m -> session.equals(m.get("session_id"))), "phiên toàn UNSOLD thuộc tab Đã kết thúc");
    }

    @Test
    @DisplayName("Mở sửa phiên đã lên lịch nạp đúng phiên đó; lưu: đổi tên/giờ, gỡ lô về trạng thái cũ, thêm lô mới")
    void editScheduledSessionKeepsItsData() {
        String a = lot();
        String b = lot();
        String c = lot();
        OffsetDateTime start = OffsetDateTime.now().plusDays(5).withNano(0);
        String session = (String) sessions.publish(staff, body("Phiên gốc", start, List.of(a, b))).get("session_id");

        Map<String, Object> setup = sessions.setup(staff, session);
        @SuppressWarnings("unchecked")
        Map<String, Object> draft = (Map<String, Object>) setup.get("draft");
        assertEquals("Phiên gốc", draft.get("name"), "nạp đúng phiên đang sửa, không phải phiên mới");
        assertEquals(List.of(a, b), draft.get("lot_ids"));
        assertTrue((Boolean) ((Map<?, ?>) setup.get("editing")).get("editable"));
        List<?> eligible = (List<?>) setup.get("eligible_lots");
        assertTrue(eligible.stream().anyMatch(l -> a.equals(((Map<?, ?>) l).get("consignment_id"))), "lô đang trong phiên vẫn hiện để sắp xếp");

        OffsetDateTime later = start.plusDays(1);
        sessions.update(staff, session, body("Phiên đã sửa", later, List.of(a, c)));

        long sid = num(session);
        assertEquals("Phiên đã sửa", jdbc.queryForObject("select name from ops.auction_session where session_id = ?", String.class, sid));
        assertEquals("VERIFIED", status(b), "lô gỡ ra về trạng thái trước khi xếp phiên");
        assertNull(jdbc.queryForObject("select auction_id from ops.consignment where consignment_id = ?", Long.class, num(b)));
        assertEquals("SCHEDULED", status(c));
        assertEquals(2, jdbc.queryForObject("select count(*) from auction.auction where session_id = ?", Integer.class, sid));
        assertTrue(later.isEqual(jdbc.queryForObject("""
                select a.start_time from auction.auction a join ops.consignment c on c.auction_id = a.auction_id where c.consignment_id = ?""",
                OffsetDateTime.class, num(a))), "lô giữ nguyên theo giờ mới của phiên");
    }

    @Test
    @DisplayName("Đã có người đặt cọc: không đổi giờ, không gỡ lô đó; phiên trong 24 giờ thì khóa")
    void sensitiveChangesAreBlocked() {
        String a = lot();
        String b = lot();
        OffsetDateTime start = OffsetDateTime.now().plusDays(5).withNano(0);
        String session = (String) sessions.publish(staff, body("Phiên có cọc", start, List.of(a, b))).get("session_id");
        long auction = jdbc.queryForObject("select auction_id from ops.consignment where consignment_id = ?", Long.class, num(a));
        jdbc.update("insert into auction.auction_deposit (auction_id, user_id, required_amount, status, paid_at) values (?, ?, 120000, 'LOCKED', now())", auction, user("BUYER"));

        ApiException time = assertThrows(ApiException.class, () -> sessions.update(staff, session, body("Phiên có cọc", start.plusDays(1), List.of(a, b))));
        assertEquals(HttpStatus.CONFLICT, time.getStatus());
        ApiException remove = assertThrows(ApiException.class, () -> sessions.update(staff, session, body("Phiên có cọc", start, List.of(b))));
        assertEquals(HttpStatus.CONFLICT, remove.getStatus());
        sessions.update(staff, session, body("Đổi tên vẫn được", start, List.of(a, b)));

        String soon = (String) sessions.publish(staff, body("Phiên sắp mở", OffsetDateTime.now().plusHours(10).withNano(0), List.of(lot()))).get("session_id");
        assertFalse((Boolean) ((Map<?, ?>) sessions.setup(staff, soon).get("editing")).get("editable"));
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class,
                () -> sessions.update(staff, soon, body("x", OffsetDateTime.now().plusDays(3), List.of()))).getStatus());
    }

    @Test
    @DisplayName("Giữ nhiều bản nháp: lưu bản này, soạn phiên khác, mở lại đúng từng bản, xuất bản/xoá một bản không ảnh hưởng bản kia")
    void severalDraftsSideBySide() {
        OffsetDateTime start = OffsetDateTime.now().plusDays(3).withNano(0);
        String first = (String) sessions.saveDraft(staff, body("Nháp A", start, List.of(lot()))).get("draft_id");
        // Phiên mới (không gửi draft_id) không đè bản nháp A
        assertNull(sessions.setup(staff).get("draft"), "soạn phiên mới thì trang trống");
        String second = (String) sessions.saveDraft(staff, body("Nháp B", start, List.of())).get("draft_id");
        assertFalse(first.equals(second));
        // Lưu tiếp bản A theo draft_id
        Map<String, Object> again = body("Nháp A sửa", start, List.of());
        again.put("draft_id", first);
        assertEquals(first, sessions.saveDraft(staff, again).get("draft_id"));
        assertEquals("Nháp A sửa", ((Map<?, ?>) sessions.setup(staff, null, first).get("draft")).get("name"));
        assertEquals("Nháp B", ((Map<?, ?>) sessions.setup(staff, null, second).get("draft")).get("name"));
        assertEquals(2L, ((Number) ((Map<?, ?>) sessions.list(staff, "DRAFT", null, null, null, null, null, null).get("counts")).get("DRAFT")).longValue());

        // Xuất bản bản B từ chính bản nháp đó; bản A vẫn còn
        Map<String, Object> publishB = body("Nháp B", start, List.of(lot()));
        publishB.put("draft_id", second);
        assertEquals(second, sessions.publish(staff, publishB).get("session_id"));
        sessions.deleteDraft(staff, first);
        assertEquals(0L, ((Number) ((Map<?, ?>) sessions.list(staff, "DRAFT", null, null, null, null, null, null).get("counts")).get("DRAFT")).longValue());
        // Bản nháp của người khác: không mở, không xoá được
        String other = (String) sessions.saveDraft(user("STAFF"), body("Của người khác", start, List.of())).get("draft_id");
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> sessions.setup(staff, null, other)).getStatus());
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> sessions.deleteDraft(staff, other)).getStatus());
    }

    @Test
    @DisplayName("Phiên xếp từ hồ sơ Premium mang loại PREMIUM, hiện ở danh sách đấu giá và lọc theo loại được")
    void premiumLotsAreMarkedAndFilterable() {
        String a = lot(); // hồ sơ Premium đã nhập kho
        sessions.publish(staff, body("Phiên Premium", OffsetDateTime.now().plusDays(4).withNano(0), List.of(a)));
        long auction = jdbc.queryForObject("select auction_id from ops.consignment where consignment_id = ?", Long.class, num(a));
        assertEquals("PREMIUM", jdbc.queryForObject("select service_type from auction.auction where auction_id = ?", String.class, auction));
        String keyword = jdbc.queryForObject("select p.product_name from auction.auction x join catalog.product p using (product_id) where x.auction_id = ?",
                String.class, auction);
        var premium = auctions.listAuctions(null, keyword, null, null, null, null, null, 1, 12, null, "PREMIUM");
        assertEquals(1L, premium.total());
        assertEquals("PREMIUM", premium.items().get(0).serviceType());
        assertEquals(0L, auctions.listAuctions(null, keyword, null, null, null, null, null, 1, 12, null, "ONLINE").total());
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class,
                () -> auctions.listAuctions(null, keyword, null, null, null, null, null, 1, 12, null, "VIP")).getStatus());
    }

    @Test
    @DisplayName("Bản nháp hiện ở tab Bản nháp, chỉ với người soạn")
    void draftIsListedForItsAuthor() {
        sessions.saveDraft(staff, body("Nháp của tôi", OffsetDateTime.now().plusDays(3).withNano(0), List.of(lot())));
        Map<String, Object> mine = sessions.list(staff, "DRAFT", null, null, null, null, null, null);
        assertEquals(1L, ((Number) ((Map<?, ?>) mine.get("counts")).get("DRAFT")).longValue());
        Map<?, ?> row = (Map<?, ?>) ((List<?>) mine.get("data")).get(0);
        assertEquals("DRAFT", row.get("status"));
        assertEquals("Nháp của tôi", row.get("name"));
        assertEquals(1, row.get("lot_count"));
        Map<String, Object> other = sessions.list(user("STAFF"), "DRAFT", null, null, null, null, null, null);
        assertEquals(0L, ((Number) ((Map<?, ?>) other.get("counts")).get("DRAFT")).longValue());
    }
}
