package com.nexus.backend.staffops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.session.AuctionCancelService;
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
import org.springframework.transaction.annotation.Transactional;

/** Hủy phiên theo ngưỡng Reserve (mục 6.8, AT-18): 30 triệu Auction tự hủy, 80 triệu phải qua Admin; hoàn 100% cọc. */
@SpringBootTest
@Transactional
class AuctionCancelV08IntegrationTest {

    private static final BigDecimal DEPOSIT = new BigDecimal("3000000");

    @Autowired AuctionCancelService cancels;
    @Autowired JdbcTemplate jdbc;

    long staff;
    long admin;
    long bidder;

    @BeforeEach
    void users() {
        jdbc.update("insert into identity.role (role_name) values ('ADMIN') on conflict (role_name) do nothing");
        staff = user("STAFF");
        admin = user("ADMIN");
        bidder = user("BUYER");
        jdbc.update("insert into commerce.wallet (user_id, balance, held_balance) values (?, 0, ?)", bidder, DEPOSIT);
    }

    private long user(String role) {
        String name = "zq-ac-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        return id;
    }

    /** Phiên ACTIVE có Reserve cho trước, một bid VALID và cọc LOCKED của bidder */
    private long liveAuctionWithBid(long reserve) {
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price) values ((select min(category_id) from catalog.category), ?, ?)
                returning product_id""", Long.class, "ac-" + UUID.randomUUID(), reserve);
        long auction = jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, reserve_price, status)
                values (?, now() - interval '1 hour', now() + interval '1 day', 100000, ?, ?, 'ACTIVE') returning auction_id""",
                Long.class, product, reserve / 2, reserve);
        jdbc.update("insert into auction.auction_deposit (auction_id, user_id, required_amount, status, paid_at) values (?, ?, ?, 'LOCKED', now())",
                auction, bidder, DEPOSIT);
        jdbc.update("insert into trading.bid (user_id, auction_id, bid_amount, status) values (?, ?, ?, 'VALID')", bidder, auction, reserve / 2);
        return auction;
    }

    private String auctionStatus(long auction) {
        return jdbc.queryForObject("select status from auction.auction where auction_id = ?", String.class, auction);
    }

    private void assertRefunded(long auction) {
        assertEquals("REFUNDED", jdbc.queryForObject("select status from auction.auction_deposit where auction_id = ? and user_id = ?",
                String.class, auction, bidder));
        Map<String, Object> w = jdbc.queryForMap("select balance, held_balance from commerce.wallet where user_id = ?", bidder);
        assertEquals(0, DEPOSIT.compareTo((BigDecimal) w.get("balance")), "100% deposit back to balance");
        assertEquals(0, BigDecimal.ZERO.compareTo((BigDecimal) w.get("held_balance")));
        assertEquals("VALID", jdbc.queryForObject("select status from trading.bid where auction_id = ?", String.class, auction),
                "bid history untouched");
    }

    private static String aid(long auction) {
        return PublicId.format(PublicId.AUCTION, auction);
    }

    @Test
    void belowThresholdAuctionStaffCancelsDirectlyAndRefundsDeposits() {
        long auction = liveAuctionWithBid(30_000_000L);
        Map<String, Object> r = cancels.request(staff, false, aid(auction), "Seller vi phạm chính sách", List.of("https://ex.test/proof.jpg"));
        assertEquals("APPROVED", r.get("status"));
        assertEquals(true, r.get("direct"));
        assertEquals(1, r.get("refunded_deposits"));
        assertEquals("CANCELLED", auctionStatus(auction));
        assertEquals("Seller vi phạm chính sách", jdbc.queryForObject("select cancel_reason from auction.auction where auction_id = ?",
                String.class, auction));
        assertRefunded(auction);
        assertEquals(1L, jdbc.queryForObject("""
                select count(*) from audit.audit_log where action = 'AUCTION_CANCELLED' and target_id = ?""", Long.class, aid(auction)));
        // Không phạt ai: không có dòng trừ điểm uy tín cho bidder
        assertEquals(0L, jdbc.queryForObject("select count(*) from identity.reputation_history where user_id = ?", Long.class, bidder));
    }

    @Test
    void atOrAboveThresholdNeedsAdminApproval() {
        long auction = liveAuctionWithBid(80_000_000L);
        Map<String, Object> r = cancels.request(staff, false, aid(auction), "Nghi hàng giả", List.of());
        assertEquals("PENDING", r.get("status"));
        assertEquals("ACTIVE", auctionStatus(auction), "auction keeps running until Admin decides");
        assertTrue(jdbc.queryForObject("select count(*) from ops.staff_notification where user_id = ? and kind = 'AUCTION_CANCEL_REQUEST'",
                Long.class, admin) >= 1);
        // Không được trình đơn thứ hai khi đang chờ
        ApiException dup = assertThrows(ApiException.class, () -> cancels.request(staff, false, aid(auction), "again", null));
        assertEquals(HttpStatus.CONFLICT, dup.getStatus());

        Map<String, Object> approved = cancels.decide(admin, (String) r.get("request_id"), true, null);
        assertEquals("APPROVED", approved.get("status"));
        assertEquals("CANCELLED", auctionStatus(auction));
        assertRefunded(auction);
        assertEquals(1L, jdbc.queryForObject("select count(*) from ops.staff_notification where user_id = ? and kind = 'AUCTION_CANCEL_DECISION'",
                Long.class, staff));
    }

    @Test
    void approvalAuditKeepsTheAdminDecisionAndItsDocument() {
        long auction = liveAuctionWithBid(80_000_000L);
        Map<String, Object> r = cancels.request(staff, false, aid(auction), "Nghi hàng giả", List.of());
        List<Map<String, Object>> docs = List.of(Map.of("name", "cong-van.pdf", "url", "/uploads/ops-x.pdf", "type", "DOCUMENT"));
        cancels.decide(admin, (String) r.get("request_id"), true, "Đối chiếu công văn cơ quan chức năng", docs);
        Map<String, Object> audit = jdbc.queryForMap("""
                select reason, after_data::text as after_data from audit.audit_log
                where action = 'AUCTION_CANCELLED' and target_id = ? order by audit_id desc limit 1""", aid(auction));
        String reason = (String) audit.get("reason");
        assertTrue(reason.contains("Đối chiếu công văn cơ quan chức năng"), reason);
        assertTrue(reason.contains("Nghi hàng giả"), reason);
        String after = (String) audit.get("after_data");
        assertTrue(after.contains("decision_note") && after.contains("/uploads/ops-x.pdf"), after);
    }

    @Test
    void adminRejectNeedsNoteAndAuctionContinues() {
        long auction = liveAuctionWithBid(50_000_000L); // đúng ngưỡng cũng phải trình
        String req = (String) cancels.request(staff, false, aid(auction), "Lý do", null).get("request_id");
        assertThrows(ApiException.class, () -> cancels.decide(admin, req, false, " "));
        Map<String, Object> rejected = cancels.decide(admin, req, false, "Bằng chứng chưa đủ");
        assertEquals("REJECTED", rejected.get("status"));
        assertEquals("ACTIVE", auctionStatus(auction));
        assertEquals("LOCKED", jdbc.queryForObject("select status from auction.auction_deposit where auction_id = ?", String.class, auction));
    }

    @Test
    void adminCancelsHighValueAuctionDirectly() {
        long auction = liveAuctionWithBid(80_000_000L);
        Map<String, Object> r = cancels.request(admin, true, aid(auction), "Admin hủy", null);
        assertEquals("APPROVED", r.get("status"));
        assertEquals("CANCELLED", auctionStatus(auction));
    }

    @Test
    void approvingAfterAuctionEndedVoidsTheRequest() {
        long auction = liveAuctionWithBid(80_000_000L);
        String req = (String) cancels.request(staff, false, aid(auction), "Lý do", null).get("request_id");
        jdbc.update("update auction.auction set status = 'ENDED' where auction_id = ?", auction);
        Map<String, Object> r = cancels.decide(admin, req, true, null);
        assertEquals("VOID", r.get("status"));
        assertEquals("ENDED", auctionStatus(auction));
    }

    @Test
    void requesterCanWithdrawPendingAndEndedAuctionsCannotBeCancelled() {
        long auction = liveAuctionWithBid(80_000_000L);
        String req = (String) cancels.request(staff, false, aid(auction), "Lý do", null).get("request_id");
        assertThrows(ApiException.class, () -> cancels.withdraw(admin, req), "only the requester");
        assertEquals("WITHDRAWN", cancels.withdraw(staff, req).get("status"));
        Map<String, Object> policy = cancels.policy(auction);
        assertEquals(true, policy.get("requires_admin"));
        assertEquals(true, policy.get("cancellable"));
        assertNull(policy.get("pending_request_id"));

        jdbc.update("update auction.auction set status = 'UNSOLD' where auction_id = ?", auction);
        ApiException ended = assertThrows(ApiException.class, () -> cancels.request(staff, false, aid(auction), "Lý do", null));
        assertEquals(HttpStatus.CONFLICT, ended.getStatus());
        assertThrows(ApiException.class, () -> cancels.request(staff, false, aid(auction), " ", null), "reason required");
    }
}
