package com.nexus.backend.cart;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.cart.repository.CartRepository;
import com.nexus.backend.cart.repository.AuctionForfeitureRepository;
import com.nexus.backend.cart.service.AuctionForfeitureService;
import com.nexus.backend.cart.service.CartExpiryScheduler;
import com.nexus.backend.cart.service.CartService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.payment.dto.CheckoutModels.*;
import com.nexus.backend.payment.repository.CheckoutRepository;
import com.nexus.backend.payment.service.CheckoutService;
import com.nexus.backend.payment.service.VnpayGateway;
import com.nexus.backend.reputation.ReputationService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.doThrow;

/** Commits append-only bookkeeping. Only run with an explicitly supplied disposable PostgreSQL DB. */
@EnabledIfEnvironmentVariable(named = "FORFEIT_TEST_DB_URL", matches = ".+")
@SpringBootTest(properties = {
        "spring.datasource.url=${FORFEIT_TEST_DB_URL}",
        "app.cart.cleanup-initial-delay-ms=3600000", "app.cart.cleanup-interval-ms=3600000",
        "VNPAY_TMN_CODE=QA_FORFEIT", "VNPAY_HASH_SECRET=qa-only-forfeiture-test-signing-key",
        "VNPAY_RETURN_URL=http://127.0.0.1/qa-return", "VNPAY_QUERY_URL=http://127.0.0.1:1/disabled"
})
class ForfeitureIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired TransactionTemplate tx;
    @Autowired CartExpiryScheduler scheduler;
    @Autowired CartService carts;
    @Autowired CartRepository cartRepository;
    @Autowired CheckoutRepository payments;
    @Autowired CheckoutService checkout;
    @Autowired VnpayGateway gateway;
    @Autowired AuctionForfeitureRepository forfeitures;
    @Autowired ReputationService reputation;
    @MockitoSpyBean AuditService audit;

    record Lot(long buyer, long seller, long product, long auction, long deposit, long wallet, long inventory,
               long cartItem, BigDecimal amount) {}

    @Test
    void overdueWinnerForfeitsOnceWithTwoSharesAndBuyerOnlyPenalty() {
        Lot lot = lot(25, true, "10000.00");
        tx.executeWithoutResult(s -> role(lot.buyer(), "SELLER"));
        long runner = tx.execute(s -> user("BUYER"));
        tx.executeWithoutResult(s -> jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount) values (?, ?,140000)", runner, lot.auction()));
        scheduler.cleanup();
        scheduler.cleanup();
        assertForfeited(lot, "7000.00", "3000.00");
        assertMoney("100", jdbc.queryForObject("select score from identity.reputation_score where user_id=? and role='SELLER'", BigDecimal.class, lot.buyer()));
        assertMoney("100", jdbc.queryForObject("select score from identity.reputation_score where user_id=? and role='BUYER'", BigDecimal.class, runner));
        assertEquals(lot.buyer(), jdbc.queryForObject("select winner_id from auction.auction where auction_id=?", Long.class, lot.auction()));
        assertEquals("ENDED", text("select status from auction.auction where auction_id=?", lot.auction()));
        assertEquals("NOT_COMPLETED", text("select settlement_status from auction.auction where auction_id=?", lot.auction()));
    }

    @Test
    void expiredDepositIsFoundEvenWithoutCartRow() {
        Lot lot = lot(49, false, "10000.00");
        scheduler.cleanup();
        assertForfeited(lot, "7000.00", "3000.00");
    }

    @Test
    void beforeDeadlineAndNonWinnerAreNotPenalized() {
        Lot lot = lot(23, true, "10000.00");
        Lot notWinner = lot(25, true, "10000.00");
        tx.executeWithoutResult(s -> jdbc.update("update auction.auction set winner_id=? where auction_id=?", lot.buyer(), notWinner.auction()));
        scheduler.cleanup();
        assertUntouched(lot);
        assertUntouched(notWinner);
    }

    @Test
    void manualDeclineUsesSameBookkeepingAndInvalidatesReadyCheckout() {
        Lot lot = lot(2, true, "10001.01");
        var session = checkout.start(lot.buyer(), UUID.randomUUID());
        var response = carts.remove(lot.buyer(), "CP-" + lot.cartItem());
        assertMoney("10001.01", (BigDecimal) response.get("forfeited_amount"));
        assertForfeited(lot, "7000.71", "3000.30");
        assertEquals("failed", checkout.get(lot.buyer(), session.id()).status());
        assertThrows(com.nexus.backend.common.exception.ApiException.class,
                () -> carts.add(lot.buyer(), "PRD-" + lot.product(), 1));
    }

    @Test
    void deletingExpiredWinnerAlsoForfeitsInsteadOfLeavingHeldMoney() {
        Lot lot = lot(25, true, "10000.00");
        carts.remove(lot.buyer(), "CP-" + lot.cartItem());
        assertForfeited(lot, "7000.00", "3000.00");
    }

    @Test
    void successfulPaymentIsNeverPenalizedEvenIfLegacyDepositStillSaysHeld() {
        Lot lot = lot(2, true, "10000.00");
        Map<String,String> callback = pending(lot);
        assertEquals("00", checkout.ipn(callback).get("RspCode"));
        assertEquals("CLEARED", depositStatus(lot));
        tx.executeWithoutResult(s -> {
            jdbc.update("update auction.auction set end_time=now()-interval '25 hours',start_time=now()-interval '27 hours' where auction_id=?", lot.auction());
            // Inconsistent old fixture: a successful payment must still prevent forfeiture.
            jdbc.update("update auction.auction_deposit set status='HELD' where deposit_id=?", lot.deposit());
        });
        scheduler.cleanup();
        assertEquals("HELD", depositStatus(lot));
        assertEquals(0, count("select count(*) from commerce.deposit_forfeiture where auction_id=?", lot.auction()));
        assertEquals(0, count("select count(*) from identity.reputation_history where user_id=?", lot.buyer()));
    }

    @Test
    void pendingPaymentAndLateSuccessfulCallbackRaceDoesNotForfeit() throws Exception {
        Lot lot = lot(25, true, "10000.00");
        Map<String,String> callback = pending(lot);
        scheduler.cleanup();
        assertUntouched(lot);
        runTogether(() -> assertEquals("00", checkout.ipn(callback).get("RspCode")), scheduler::cleanup);
        scheduler.cleanup();
        assertEquals("CLEARED", depositStatus(lot));
        assertMoney("0", jdbc.queryForObject("select held_balance from commerce.wallet where wallet_id=?", BigDecimal.class, lot.wallet()));
        assertEquals(0, count("select count(*) from commerce.deposit_forfeiture where auction_id=?", lot.auction()));
        assertEquals(0, count("select count(*) from identity.reputation_history where user_id=?", lot.buyer()));
        assertEquals("02", checkout.ipn(callback).get("RspCode"));
    }

    @Test
    void definitivelyFailedPaymentCanThenExpire() {
        Lot lot = lot(25, true, "10000.00");
        Map<String,String> failed = new TreeMap<>(pending(lot));
        failed.remove("vnp_SecureHash");
        failed.put("vnp_ResponseCode", "24");
        failed.put("vnp_TransactionStatus", "02");
        failed.put("vnp_SecureHash", gateway.sign(VnpayGateway.canonical(failed)));
        assertEquals("00", checkout.ipn(failed).get("RspCode"));
        // Đặc tả 6.6: thanh toán thất bại phải được Finance xác minh trước khi tịch thu (kể cả khi job sự cố chưa kịp tạo hồ sơ)
        scheduler.cleanup();
        assertUntouched(lot);
        incident(lot, "PENDING");
        scheduler.cleanup();
        assertUntouched(lot);
        tx.executeWithoutResult(s -> jdbc.update("update commerce.payment_incident set status='NOT_GATEWAY_ERROR' where auction_id=?", lot.auction()));
        scheduler.cleanup();
        assertForfeited(lot, "7000.00", "3000.00");
    }

    @Test
    void failedPaymentOfAnotherOrderDoesNotHoldThisAuction() {
        // Lỗi thanh toán đơn B (phiên khác) của cùng Winner không được gán sang phiên A
        Lot a = lot(25, true, "10000.00");
        Lot b = lot(1, true, "10000.00");
        Map<String,String> failed = new TreeMap<>(pending(b));
        failed.remove("vnp_SecureHash");
        failed.put("vnp_ResponseCode", "24");
        failed.put("vnp_TransactionStatus", "02");
        failed.put("vnp_SecureHash", gateway.sign(VnpayGateway.canonical(failed)));
        assertEquals("00", checkout.ipn(failed).get("RspCode"));
        tx.executeWithoutResult(s -> jdbc.update("update commerce.vnpay_attempt set user_id=?, created_at=now() where reference=?",
                a.buyer(), failed.get("vnp_TxnRef")));
        assertFalse(forfeitures.paymentIssueUnresolved(a.auction()));
        scheduler.cleanup();
        assertForfeited(a, "7000.00", "3000.00");
    }

    @Test
    void verifiedGatewayErrorIsNeverAutoForfeited() {
        // A06 (rà soát 28/11): lỗi cổng đã xác minh thì không phạt Winner
        Lot lot = lot(25, true, "10000.00");
        incident(lot, "GATEWAY_ERROR");
        scheduler.cleanup();
        assertUntouched(lot);
    }

    private void incident(Lot lot, String status) {
        tx.executeWithoutResult(s -> jdbc.update("""
                insert into commerce.payment_incident (auction_id, winner_id, status) values (?, ?, ?)
                on conflict (auction_id) do update set status = excluded.status""", lot.auction(), lot.buyer(), status));
    }

    @Test
    void twoWorkersAndManualDeleteCannotDoubleDebit() throws Exception {
        Lot lot = lot(25, true, "10000.00");
        runTogether(scheduler::cleanup, () -> {
            try { carts.remove(lot.buyer(), "CP-" + lot.cartItem()); }
            catch (com.nexus.backend.common.exception.ApiException e) {
                assertEquals(org.springframework.http.HttpStatus.NOT_FOUND, e.getStatus());
            }
        });
        scheduler.cleanup();
        assertForfeited(lot, "7000.00", "3000.00");
    }

    @Test
    void twoSchedulerWorkersAllocateOnlyOnce() throws Exception {
        Lot lot = lot(25, true, "10000.00");
        runTogether(scheduler::cleanup, scheduler::cleanup);
        assertForfeited(lot, "7000.00", "3000.00");
    }

    @Test
    void auditFailureRollsBackMoneyLedgerReputationAndCart() {
        Lot lot = lot(2, true, "10000.00");
        tx.executeWithoutResult(s -> doThrow(new IllegalStateException("Injected audit failure")).when(audit)
                .record(eq(lot.buyer()), eq("DEPOSIT_FORFEITED"), anyString(), anyString(), any(), any(), any(), any()));
        assertThrows(IllegalStateException.class, () -> carts.remove(lot.buyer(), "CP-" + lot.cartItem()));
        assertUntouched(lot);
        assertEquals(0, count("select count(*) from commerce.deposit_forfeiture where auction_id=?", lot.auction()));
        assertMoney("10000", jdbc.queryForObject("select held_balance from commerce.wallet where wallet_id=?", BigDecimal.class, lot.wallet()));
        assertEquals(1, count("select count(*) from trading.cart_product where cart_product_id=?", lot.cartItem()));
    }

    @Test
    void inconsistentHeldBalanceFailsAtomicallyAndCanBeRetried() {
        Lot lot = lot(2, true, "10000.00");
        tx.executeWithoutResult(s -> jdbc.update("update commerce.wallet set held_balance=1 where wallet_id=?", lot.wallet()));
        assertThrows(com.nexus.backend.common.exception.ApiException.class, () -> carts.remove(lot.buyer(), "CP-" + lot.cartItem()));
        assertUntouched(lot);
        assertEquals(0, count("select count(*) from commerce.deposit_forfeiture where auction_id=?", lot.auction()));
        tx.executeWithoutResult(s -> jdbc.update("update commerce.wallet set held_balance=10000 where wallet_id=?", lot.wallet()));
        carts.remove(lot.buyer(), "CP-" + lot.cartItem());
        assertForfeited(lot, "7000.00", "3000.00");
    }

    @Test
    void allocationLedgerCannotBeEditedOrDeleted() {
        Lot lot = lot(25, true, "10000.00");
        scheduler.cleanup();
        assertForfeited(lot, "7000.00", "3000.00");
        assertThrows(DataAccessException.class, () -> tx.executeWithoutResult(s -> jdbc.update("update commerce.deposit_forfeiture_entry set amount=1 where auction_id=?", lot.auction())));
        assertThrows(DataAccessException.class, () -> tx.executeWithoutResult(s -> jdbc.update("delete from commerce.deposit_forfeiture where auction_id=?", lot.auction())));
        assertEquals(2, count("select count(*) from commerce.deposit_forfeiture_entry where auction_id=?", lot.auction()));
    }

    @Test
    void oneBrokenAuctionDoesNotPreventOtherAuctionsAndCanBeRetried() {
        Lot broken = lot(25, true, "10000.00");
        Lot good = lot(25, true, "10000.00");
        long vault = jdbc.queryForObject("select warehouse_id from catalog.inventory where inventory_id=?", Long.class, broken.inventory());
        tx.executeWithoutResult(s -> jdbc.update("delete from catalog.inventory where inventory_id=?", broken.inventory()));
        scheduler.cleanup();
        assertUntouched(broken);
        assertForfeited(good, "7000.00", "3000.00");
        tx.executeWithoutResult(s -> jdbc.update("insert into catalog.inventory(user_id,warehouse_id,product_id,total_quantity) values (?,?,?,1)", broken.seller(), vault, broken.product()));
        scheduler.cleanup();
        assertForfeited(broken, "7000.00", "3000.00");
    }

    @Test
    void selectedLotsRemainAllOrNothingWhenSecondDepositIsInconsistent() {
        Lot first = lot(2, true, "10000.00");
        Lot second = lot(2, true, "10000.00");
        tx.executeWithoutResult(s -> {
            jdbc.update("update auction.auction set winner_id=? where auction_id=?", first.buyer(), second.auction());
            jdbc.update("update auction.auction_deposit set user_id=? where deposit_id=?", first.buyer(), second.deposit());
            jdbc.update("update trading.bid set user_id=? where auction_id=?", first.buyer(), second.auction());
            jdbc.update("update trading.cart_product set cart_id=(select cart_id from trading.cart_product where cart_product_id=?) where cart_product_id=?", first.cartItem(), second.cartItem());
            jdbc.update("update commerce.wallet set held_balance=15000 where wallet_id=?", first.wallet());
        });
        assertThrows(com.nexus.backend.common.exception.ApiException.class, () -> carts.removeSelected(first.buyer()));
        assertEquals("HELD", depositStatus(first));
        assertEquals("HELD", depositStatus(second));
        assertMoney("15000", jdbc.queryForObject("select held_balance from commerce.wallet where wallet_id=?", BigDecimal.class, first.wallet()));
        assertEquals(0, count("select count(*) from identity.reputation_history where user_id=?", first.buyer()));
        assertEquals(0, count("select count(*) from commerce.deposit_forfeiture where buyer_id=?", first.buyer()));
        assertEquals(2, count("select count(*) from trading.cart_product cp join commerce.cart c using(cart_id) where c.user_id=?", first.buyer()));
    }

    @Test
    void onlyEndedWinnerHeldDepositsQualifyForAutomaticDefault() {
        for (String state : List.of("ACTIVE", "CANCELLED", "UNSOLD")) {
            Lot lot = lot(25, true, "10000.00");
            tx.executeWithoutResult(s -> {
                jdbc.update("update auction.auction set status=? where auction_id=?", state, lot.auction());
                // Keep ACTIVE away from the separate auction closing scheduler.
                if (state.equals("ACTIVE")) jdbc.update("update auction.auction set end_time=now()+interval '1 day' where auction_id=?", lot.auction());
            });
            scheduler.cleanup();
            assertUntouched(lot);
        }
        Lot locked = lot(25, true, "10000.00");
        tx.executeWithoutResult(s -> jdbc.update("update auction.auction_deposit set status='LOCKED' where deposit_id=?", locked.deposit()));
        scheduler.cleanup();
        assertEquals("LOCKED", depositStatus(locked));
    }

    @Test
    void crossPurchasesByDualRoleUsersDoNotDeadlock() throws Exception {
        Lot first = lot(2, true, "10000.00"), second = lot(2, true, "10000.00");
        tx.executeWithoutResult(s -> {
            role(first.buyer(), "SELLER"); role(second.buyer(), "SELLER");
            jdbc.update("update catalog.inventory set user_id=? where inventory_id=?", second.buyer(), first.inventory());
            jdbc.update("update catalog.inventory set user_id=? where inventory_id=?", first.buyer(), second.inventory());
        });
        CyclicBarrier bothBuyersLocked = new CyclicBarrier(2);
        java.util.function.Consumer<Lot> decline = lot -> tx.executeWithoutResult(s -> {
            cartRepository.lockBuyer(lot.buyer());
            try { bothBuyersLocked.await(10, TimeUnit.SECONDS); }
            catch (Exception e) { throw new AssertionError(e); }
            carts.remove(lot.buyer(), "CP-" + lot.cartItem());
        });
        runTogether(() -> decline.accept(first), () -> decline.accept(second));
        for (Lot lot : List.of(first, second)) {
            assertEquals("FORFEITED", depositStatus(lot));
            assertEquals(2, count("select count(*) from commerce.deposit_forfeiture_entry where auction_id=?", lot.auction()));
            assertMoney("0", jdbc.queryForObject("select held_balance from commerce.wallet where wallet_id=?", BigDecimal.class, lot.wallet()));
            assertMoney("100", jdbc.queryForObject("select score from identity.reputation_score where user_id=? and role='SELLER'", BigDecimal.class, lot.buyer()));
        }
    }

    @Test
    void configuredPaymentWindowIsUsedInsteadOfHardcoded24Hours() {
        Lot lot = lot(2, true, "10000.00");
        scheduler.cleanup();
        assertUntouched(lot); // Default 24 hours: not due.
        var oneHour = new AuctionForfeitureService(forfeitures,cartRepository,reputation,audit,1,new BigDecimal("70"),20);
        tx.executeWithoutResult(s -> oneHour.expire(lot.auction()));
        assertForfeited(lot, "7000.00", "3000.00");
    }

    @Test
    void twoVaultsOfSameSellerAreValidButAmbiguousOwnershipIsRejected() {
        Lot lot = lot(2, true, "10000.00");
        long vault = tx.execute(s -> jdbc.queryForObject("insert into catalog.warehouse(warehouse_name,warehouse_address) values ('Other vault','QA') returning warehouse_id", Long.class));
        tx.executeWithoutResult(s -> jdbc.update("insert into catalog.inventory(user_id,warehouse_id,product_id,total_quantity) values (?,?,?,1)", lot.seller(), vault, lot.product()));
        carts.remove(lot.buyer(), "CP-" + lot.cartItem());
        assertForfeited(lot, "7000.00", "3000.00");
        Lot ambiguous = lot(2, true, "10000.00");
        tx.executeWithoutResult(s -> jdbc.update("insert into catalog.inventory(user_id,warehouse_id,product_id,total_quantity) values (?,?,?,1)", lot.seller(), vault, ambiguous.product()));
        assertThrows(com.nexus.backend.common.exception.ApiException.class, () -> carts.remove(ambiguous.buyer(), "CP-" + ambiguous.cartItem()));
        assertUntouched(ambiguous);
    }

    @Test
    void smallestAmountAllocationNeverCreatesOrLosesMoney() {
        Lot lot = lot(2, true, "0.01");
        carts.remove(lot.buyer(), "CP-" + lot.cartItem());
        assertForfeited(lot, "0.01", "0.00");
    }

    private void assertForfeited(Lot lot, String sellerShare, String platformShare) {
        assertEquals("FORFEITED", depositStatus(lot));
        assertEquals(1, count("select count(*) from commerce.deposit_forfeiture where auction_id=?", lot.auction()));
        assertEquals(2, count("select count(*) from commerce.deposit_forfeiture_entry where auction_id=?", lot.auction()));
        assertMoney(sellerShare, jdbc.queryForObject("select amount from commerce.deposit_forfeiture_entry where auction_id=? and beneficiary='SELLER' and beneficiary_user_id=?", BigDecimal.class, lot.auction(), lot.seller()));
        assertMoney(platformShare, jdbc.queryForObject("select amount from commerce.deposit_forfeiture_entry where auction_id=? and beneficiary='PLATFORM' and beneficiary_user_id is null", BigDecimal.class, lot.auction()));
        assertMoney(lot.amount().toPlainString(), jdbc.queryForObject("select sum(amount) from commerce.deposit_forfeiture_entry where auction_id=?", BigDecimal.class, lot.auction()));
        assertMoney("0", jdbc.queryForObject("select held_balance from commerce.wallet where wallet_id=?", BigDecimal.class, lot.wallet()));
        assertMoney("1000000", jdbc.queryForObject("select balance from commerce.wallet where wallet_id=?", BigDecimal.class, lot.wallet()));
        assertEquals(1, count("select count(*) from commerce.wallet_transaction where auction_id=? and transaction_type='DEPOSIT_FORFEIT'", lot.auction()));
        assertMoney("80", jdbc.queryForObject("select score from identity.reputation_score where user_id=? and role='BUYER'", BigDecimal.class, lot.buyer()));
        assertEquals(1, count("select count(*) from identity.reputation_history where user_id=? and role='BUYER'", lot.buyer()));
        assertEquals(1, count("select count(*) from audit.audit_log where action='DEPOSIT_FORFEITED' and target_id=?", "AUC-%03d".formatted(lot.auction())));
        assertEquals(0, count("select count(*) from trading.cart_product where auction_id=?", lot.auction()));
        // 70% về ví Seller ngay khi tịch thu (AT-15), đúng một bút toán FORFEIT_SHARE
        assertMoney(sellerShare, jdbc.queryForObject("select coalesce(sum(balance),0) from commerce.wallet where user_id=?", BigDecimal.class, lot.seller()));
        assertEquals(new BigDecimal(sellerShare).signum() > 0 ? 1 : 0, count("""
                select count(*) from commerce.wallet_transaction t join commerce.wallet w on w.wallet_id=t.wallet_id
                where w.user_id=? and t.auction_id=? and t.transaction_type='FORFEIT_SHARE'""", lot.seller(), lot.auction()));
    }
    private void assertUntouched(Lot lot) {
        assertEquals("HELD", depositStatus(lot));
        assertEquals(0, count("select count(*) from identity.reputation_history where user_id=?", lot.buyer()));
    }
    private String depositStatus(Lot lot) { return text("select status from auction.auction_deposit where deposit_id=?", lot.deposit()); }
    private String text(String sql, Object... args) { return jdbc.queryForObject(sql, String.class, args); }
    private int count(String sql, Object... args) { return jdbc.queryForObject(sql, Integer.class, args); }
    private static void assertMoney(String expected, BigDecimal actual) { assertEquals(0, new BigDecimal(expected).compareTo(actual)); }

    private Lot lot(int endedHoursAgo, boolean inCart, String amount) {
        return tx.execute(s -> {
            long buyer = user("BUYER"), seller = user("SELLER");
            long warehouse = jdbc.queryForObject("insert into catalog.warehouse(warehouse_name,warehouse_address) values ('Forfeit QA','QA') returning warehouse_id", Long.class);
            long product = jdbc.queryForObject("insert into catalog.product(category_id,product_name,price,status,review_status,sales_channel) values ((select min(category_id) from catalog.category),'Forfeit QA',150000,'ACTIVE','APPROVED','CONSIGNMENT') returning product_id", Long.class);
            long inventory = jdbc.queryForObject("insert into catalog.inventory(user_id,warehouse_id,product_id,total_quantity) values (?, ?, ?, 1) returning inventory_id", Long.class, seller, warehouse, product);
            OffsetDateTime end = OffsetDateTime.now().minusHours(endedHoursAgo);
            long auction = jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,bid_increment,start_price,status,winner_id,hammer_price,closed_at) values (?, ?, ?,1000,100000,'ENDED',?,150000,?) returning auction_id", Long.class, product, end.minusHours(2), end, buyer, end);
            jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount) values (?, ?,150000)", buyer, auction);
            long deposit = jdbc.queryForObject("insert into auction.auction_deposit(auction_id,user_id,required_amount,status,paid_at) values (?, ?,?,'HELD',now()) returning deposit_id", Long.class, auction, buyer, new BigDecimal(amount));
            long wallet = jdbc.queryForObject("insert into commerce.wallet(user_id,balance,held_balance) values (?,1000000,?) returning wallet_id", Long.class, buyer, new BigDecimal(amount));
            long cp = 0;
            if (inCart) {
                long cart = jdbc.queryForObject("insert into commerce.cart(user_id) values (?) returning cart_id", Long.class, buyer);
                cp = jdbc.queryForObject("insert into trading.cart_product(cart_id,product_id,auction_id,quantity,unit_price,is_selected) values (?, ?, ?,1,150000,true) returning cart_product_id", Long.class, cart, product, auction);
            }
            return new Lot(buyer, seller, product, auction, deposit, wallet, inventory, cp, new BigDecimal(amount));
        });
    }
    private long user(String role) {
        String name = "forfeit-" + UUID.randomUUID();
        long id = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?,'x',?) returning user_id", Long.class, name, name + "@example.test");
        role(id, role);
        return id;
    }
    private void role(long id, String role) {
        jdbc.update("insert into identity.role(role_name) values (?) on conflict(role_name) do nothing", role);
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name=?", id, role);
    }
    private Map<String,String> pending(Lot lot) {
        String reference = UUID.randomUUID().toString().replace("-", "");
        tx.executeWithoutResult(s -> {
            cartRepository.lockBuyer(lot.buyer());
            Map<String,Object> item = Map.of("product_id", "PRD-" + lot.product(), "cart_product_id", "CP-" + lot.cartItem(),
                    "lot_number", Long.toString(lot.auction()), "unit_price", new BigDecimal("150000"));
            OffsetDateTime now = OffsetDateTime.now();
            Address address = new Address("QA", "0900000000", "QA", "HCM", "QA", "QA");
            Session session = new Session(UUID.randomUUID(), List.of(item), new BigDecimal("150000"), BigDecimal.ZERO,
                    null, new BigDecimal("15000"), lot.amount(), now, now.plusMinutes(10), "pending", null, new Delivery(address, "ghn"), null);
            payments.create(lot.buyer(), UUID.randomUUID(), session);
            long order = payments.order(lot.buyer(), session, address, new Shipping("ghn", "GHN", "QA", BigDecimal.ZERO), new BigDecimal("155000"));
            payments.pendingPayment(lot.buyer(), session.id(), order, new BigDecimal("155000"), reference);
            payments.orderItem(lot.buyer(), order, lot.product(), lot.auction(), lot.cartItem(), lot.inventory(), new BigDecimal("150000"), item, false);
            session = new Session(session.id(), session.items(), session.subtotal(), session.discount(), null, session.tax(), session.depositCredit(),
                    now, session.expiresAt(), "pending", PublicId.format("ORD", order), session.delivery(), null);
            payments.complete(session, "qa-hash");
        });
        var fields = new TreeMap<String,String>();
        fields.put("vnp_TmnCode", "QA_FORFEIT"); fields.put("vnp_TxnRef", reference); fields.put("vnp_Amount", "15500000");
        fields.put("vnp_ResponseCode", "00"); fields.put("vnp_TransactionStatus", "00"); fields.put("vnp_TransactionNo", UUID.randomUUID().toString());
        fields.put("vnp_SecureHash", gateway.sign(VnpayGateway.canonical(fields)));
        return fields;
    }
    private static void runTogether(Runnable first, Runnable second) throws Exception {
        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<?>> futures = new ArrayList<>();
            for (Runnable action : List.of(first, second)) futures.add(executor.submit(() -> {
                try { assertTrue(start.await(5, TimeUnit.SECONDS)); action.run(); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new AssertionError(e); }
            }));
            start.countDown();
            for (Future<?> future : futures) future.get(20, TimeUnit.SECONDS);
        }
    }
}
