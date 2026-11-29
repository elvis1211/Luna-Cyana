package com.nexus.backend.bid;

import com.nexus.backend.auctiondeposit.service.DepositService;
import com.nexus.backend.bid.service.BuyNowService;
import com.nexus.backend.bid.service.BidService;
import com.nexus.backend.bid.service.BidPlacementService;
import com.nexus.backend.bid.dto.request.PlaceBidRequest;
import com.nexus.backend.cart.service.CartService;
import com.nexus.backend.payment.service.CheckoutService;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.exception.CodedApiException;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.transaction.TestTransaction;
import org.springframework.transaction.annotation.Transactional;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The registration race commits fixtures: requires an explicitly supplied disposable PostgreSQL DB. */
@EnabledIfEnvironmentVariable(named = "BUY_NOW_TEST_DB_URL", matches = ".+")
@SpringBootTest(properties = {"spring.datasource.url=${BUY_NOW_TEST_DB_URL}",
        "app.cart.cleanup-initial-delay-ms=3600000", "app.cart.cleanup-interval-ms=3600000"})
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Transactional
class BuyNowFlowIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired BuyNowService buyNow;
    @Autowired BidService bids;
    @Autowired BidPlacementService placement;
    @Autowired org.springframework.test.web.servlet.MockMvc mvc;
    @Autowired JwtService jwt;
    @Autowired EntityManager em;
    @Autowired DepositService deposits;
    @Autowired DataSource dataSource;
    @Autowired CartService carts;
    @Autowired CheckoutService checkout;
    record Fixture(long auction, long buyer, long product) { String id() {return "AUC-"+auction;} }

    @Test void winnerWithoutPriorBidAppearsInWonOrdersAndRoomBidLog() {
        Fixture f = fixture();
        buyNow.buyNow(f.buyer(),f.id(),"flow-win");
        em.clear();
        var won = bids.myBids(f.buyer(),"WON",null,1,50);
        assertEquals(1,won.data().size());
        assertEquals(0,new BigDecimal("500000").compareTo(won.data().getFirst().myBidAmount()));
        var room = placement.history(f.buyer(),f.id(),1,10);
        assertEquals("LEADING",room.data().getFirst().status());
        assertTrue(room.data().getFirst().mine());
    }
    @Test void roomShowsOnlyTheCurrentBuyersSettledOrder() throws Exception {
        Fixture f = fixture();
        buyNow.buyNow(f.buyer(),f.id(),"room-settlement");
        long address=jdbc.queryForObject("insert into identity.user_address(user_id,receiver_name,receiver_phone,province,district,ward,street_detail) values (?,'QA','0900000000','HCM','Q1','BN','QA') returning address_id",Long.class,f.buyer());
        long order=jdbc.queryForObject("insert into commerce.orders(user_id,address_id,order_status,payment_status,total_amount) values (?,?,'COMPLETED','PAID',490000) returning order_id",Long.class,f.buyer(),address);
        jdbc.update("insert into trading.order_product(order_id,product_id,auction_id,quantity,unit_price) values (?,?,?,1,500000)",order,f.product(),f.auction());
        Cookie own=new Cookie(AuthCookieFactory.ACCESS_COOKIE,jwt.createAccessToken(f.buyer(),List.of("BUYER"),List.of()));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/bids/room/{id}",f.id()).cookie(own))
            .andExpect(status().isOk()).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.viewer_order.order_id").value(com.nexus.backend.common.util.PublicId.format("ORD",order)));
        long other=user("BUYER");
        Cookie another=new Cookie(AuthCookieFactory.ACCESS_COOKIE,jwt.createAccessToken(other,List.of("BUYER"),List.of()));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/bids/room/{id}",f.id()).cookie(another))
            .andExpect(status().isOk()).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.viewer_order").isEmpty());
    }

    @Test void unsoldAuctionIsShownAsFinishedNotLeading() {
        // AUC-NEW-01: bid cao nhất nhưng không đạt giá sàn -> phiên UNSOLD là đã kết thúc (không thắng), không phải "đang dẫn đầu"
        Fixture f = fixture();
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount) values (?,?,100000)",f.buyer(),f.auction());
        jdbc.update("update auction.auction set status='UNSOLD', winner_id=null, closed_at=now(), end_time=now() where auction_id=?",f.auction());
        em.clear();
        assertEquals(0,bids.myBids(f.buyer(),"LEADING",null,1,50).data().size());
        assertEquals(1,bids.myBids(f.buyer(),"LOST",null,1,50).data().size());
        var summary = bids.mySummary(f.buyer());
        assertEquals(0,summary.active(),"không tính là phiên đang tham gia");
        assertEquals(0,summary.wonAwaitingPayment());
    }
    @Test void previousHighestBidderIsNotMarkedWinnerAfterSomeoneElseBuys() {
        Fixture f = fixture();
        long loser = user("BUYER");
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount) values (?,?,490000)",loser,f.auction());
        buyNow.buyNow(f.buyer(),f.id(),"flow-loser");
        em.clear();
        assertEquals(0,bids.myBids(loser,"WON",null,1,50).data().size());
        assertEquals(1,bids.myBids(loser,"LOST",null,1,50).data().size());
    }
    @Test void winningLotCanEnterCartAndCheckoutAtTheSpotPrice() {
        Fixture f = fixture();
        jdbc.update("update catalog.product set shipping_weight_grams=800,shipping_length_cm=30,shipping_width_cm=20,shipping_height_cm=12 where product_id=?",f.product());
        buyNow.buyNow(f.buyer(),f.id(),"flow-cart");
        carts.add(f.buyer(),"PRD-"+f.product(),1);
        var session = checkout.start(f.buyer(),UUID.randomUUID());
        assertEquals(0,new BigDecimal("500000").compareTo(session.subtotal()));
        assertEquals(0,new BigDecimal("10000").compareTo(session.depositCredit()));
        assertEquals(1,session.items().size());
    }
    /** CHK-01: lô chờ người bán bổ sung số đo vào giỏ được nhưng không thanh toán được, báo 409 rõ ràng, không NPE */
    @Test void lotAwaitingSellerDataStaysInCartButCannotCheckout() {
        Fixture f = fixture();
        buyNow.buyNow(f.buyer(),f.id(),"flow-awaiting");
        carts.add(f.buyer(),"PRD-"+f.product(),1);
        var ex = assertThrows(com.nexus.backend.common.exception.ApiException.class, () -> checkout.start(f.buyer(),UUID.randomUUID()));
        assertEquals(org.springframework.http.HttpStatus.CONFLICT, ex.getStatus());
        assertTrue(ex.getMessage().startsWith("SELLER_DATA_PENDING"), ex.getMessage());
    }
    @Test void bidReachingSpotRequestsBuyNowEvenWhenBelowNextStep() {
        Fixture f = fixture();
        jdbc.update("update auction.auction set bid_increment=20000 where auction_id=?",f.auction());
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount) values (?,?,490000)",user("BUYER"),f.auction());
        assertBuyNowConfirmation(f);
    }
    @Test void existingLeaderCanConfirmBuyNowInsteadOfBeingRejectedAsHighestBidder() {
        Fixture f = fixture();
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount) values (?,?,490000)",f.buyer(),f.auction());
        assertBuyNowConfirmation(f);
    }
    private void assertBuyNowConfirmation(Fixture f) {
        ApiException ex = assertThrows(ApiException.class,()->placement.placeBid(f.buyer(),
                new PlaceBidRequest(f.id(),new BigDecimal("500000"),true,true),null));
        assertInstanceOf(CodedApiException.class,ex);
        assertEquals("BUY_NOW_CONFIRM_REQUIRED",((CodedApiException)ex).getCode());
        assertEquals(0,new BigDecimal("500000").compareTo((BigDecimal)((CodedApiException)ex).getDetails().get("buy_now_price")));
    }
    @Test void staffCannotUseTheNewPurchaseEndpoint() throws Exception {
        Fixture f = fixture();
        jdbc.update("delete from identity.role_user where user_id=?",f.buyer());
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name='STAFF'",f.buyer());
        Cookie staff = new Cookie(AuthCookieFactory.ACCESS_COOKIE,jwt.createAccessToken(f.buyer(),List.of("STAFF"),List.of()));
        mvc.perform(post("/api/v1/auctions/{id}/buy-now",f.id()).cookie(staff)).andExpect(status().isForbidden());
        assertEquals("ACTIVE",jdbc.queryForObject("select status from auction.auction where auction_id=?",String.class,f.auction()));
    }
    @Test void replayPreservesFinancialAmountsAfterDepositChangesState() {
        Fixture f = fixture();
        var first = buyNow.buyNow(f.buyer(),f.id(),"flow-replay");
        for(String state:List.of("CLEARED","FORFEITED")) {
            jdbc.update("update auction.auction_deposit set status=? where auction_id=? and user_id=?",state,f.auction(),f.buyer());
            em.clear();
            assertEquals(first,buyNow.buyNow(f.buyer(),f.id(),"flow-replay"));
        }
        assertEquals(1,jdbc.queryForObject("select count(*) from trading.bid where auction_id=?",Integer.class,f.auction()));
    }
    @Test void spotReachedAtStartingPriceIsUnavailableEvenWithoutBids() {
        Fixture f=fixture();
        jdbc.update("update auction.auction set start_price=spot_price where auction_id=?",f.auction());
        var error=assertThrows(CodedApiException.class,()->buyNow.buyNow(f.buyer(),f.id(),null));
        assertEquals("BUY_NOW_NOT_AVAILABLE",error.getCode());
        assertEquals(0,jdbc.queryForObject("select count(*) from trading.bid where auction_id=?",Integer.class,f.auction()));
    }
    @Test void registrationRacingWithEarlyCloseDoesNotLeaveLosingDepositLocked() throws Exception {
        Fixture f=fixture();
        long registrant=user("BUYER");
        jdbc.update("insert into commerce.wallet(user_id,balance,held_balance) values (?,1000000,0)",registrant);
        TestTransaction.flagForCommit();
        TestTransaction.end();
        try (var lock=dataSource.getConnection(); var pool=Executors.newFixedThreadPool(2)) {
            lock.setAutoCommit(false);
            try (var statement=lock.prepareStatement("select wallet_id from commerce.wallet where user_id=? for update")) {
                statement.setLong(1,registrant); statement.executeQuery().close();
            }
            Future<?> registering=pool.submit(()->deposits.register(registrant,f.id()));
            boolean waiting=waitForLock("wallet");
            if(!waiting) lock.rollback();
            assertTrue(waiting,"Registration reached wallet lock after ACTIVE validation");
            Future<?> buying=pool.submit(()->buyNow.buyNow(f.buyer(),f.id(),"flow-registration"));
            try {
                // Old code closes first; correct code waits for registration's auction lock before closing.
                for(int i=0;i<20 && !buying.isDone();i++) {
                    if(hasLockWait("auction")) break;
                    Thread.sleep(25);
                }
            } finally { lock.commit(); }
            registering.get(10,TimeUnit.SECONDS);
            buying.get(10,TimeUnit.SECONDS);
            assertEquals("REFUNDED",jdbc.queryForObject("select status from auction.auction_deposit where user_id=? and auction_id=?",String.class,registrant,f.auction()));
            assertEquals(0,BigDecimal.ZERO.compareTo(jdbc.queryForObject("select held_balance from commerce.wallet where user_id=?",BigDecimal.class,registrant)));
            assertEquals(0,new BigDecimal("1000000").compareTo(jdbc.queryForObject("select balance from commerce.wallet where user_id=?",BigDecimal.class,registrant)));
        } finally { TestTransaction.start(); }
    }
    @Test void refundFailureRollsBackPurchaseBidWinnerAndFinancialSnapshot() {
        Fixture f=fixture();
        long loser=user("BUYER");
        jdbc.update("insert into commerce.wallet(user_id,balance,held_balance) values (?,1000000,1)",loser);
        jdbc.update("insert into auction.auction_deposit(auction_id,user_id,required_amount,status) values (?,?,10000,'LOCKED')",f.auction(),loser);
        TestTransaction.flagForCommit();
        TestTransaction.end();
        try {
            assertThrows(IllegalStateException.class,()->buyNow.buyNow(f.buyer(),f.id(),"flow-refund-rollback"));
            var auction=jdbc.queryForMap("select status,winner_id,hammer_price,closed_by_buy_now,buy_now_idempotency_key,buy_now_deposit_applied from auction.auction where auction_id=?",f.auction());
            assertEquals("ACTIVE",auction.get("status"));
            assertNull(auction.get("winner_id"));
            assertNull(auction.get("hammer_price"));
            assertNull(auction.get("buy_now_idempotency_key"));
            assertEquals(false,auction.get("closed_by_buy_now"));
            assertEquals(0,BigDecimal.ZERO.compareTo((BigDecimal)auction.get("buy_now_deposit_applied")));
            assertEquals(0,jdbc.queryForObject("select count(*) from trading.bid where auction_id=?",Integer.class,f.auction()));
            assertEquals(2,jdbc.queryForObject("select count(*) from auction.auction_deposit where auction_id=? and status='LOCKED'",Integer.class,f.auction()));
            assertEquals(0,new BigDecimal("10000").compareTo(jdbc.queryForObject("select held_balance from commerce.wallet where user_id=?",BigDecimal.class,f.buyer())));
            assertEquals(0,BigDecimal.ONE.compareTo(jdbc.queryForObject("select held_balance from commerce.wallet where user_id=?",BigDecimal.class,loser)));
            assertEquals(0,jdbc.queryForObject("select count(*) from commerce.wallet_transaction t join commerce.wallet w using(wallet_id) where w.user_id in (?,?)",Integer.class,f.buyer(),loser));
        } finally { TestTransaction.start(); }
    }
    private boolean waitForLock(String table) throws InterruptedException {
        for(int i=0;i<100;i++) { if(hasLockWait(table)) return true; Thread.sleep(25); }
        return false;
    }
    private boolean hasLockWait(String table) {
        return jdbc.queryForObject("select count(*) from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid() and wait_event_type='Lock' and lower(query) like ?",Integer.class,"%"+table+"%")>0;
    }
    private Fixture fixture() {
        long seller=user("SELLER"),buyer=user("BUYER");
        long warehouse=jdbc.queryForObject("insert into catalog.warehouse(warehouse_name,warehouse_address) values ('Buy now flow QA','QA') returning warehouse_id",Long.class);
        long product=jdbc.queryForObject("insert into catalog.product(category_id,product_name,price,status,review_status,sales_channel) values ((select min(category_id) from catalog.category),'Buy now flow QA',100000,'ACTIVE','APPROVED','CONSIGNMENT') returning product_id",Long.class);
        jdbc.update("insert into catalog.inventory(user_id,warehouse_id,product_id,total_quantity) values (?,?,?,1)",seller,warehouse,product);
        long auction=jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,bid_increment,start_price,spot_price,status) values (?,now()-interval '1 hour',now()+interval '1 hour',1000,100000,500000,'ACTIVE') returning auction_id",Long.class,product);
        jdbc.update("insert into commerce.wallet(user_id,balance,held_balance) values (?,1000000,10000)",buyer);
        jdbc.update("insert into auction.auction_deposit(auction_id,user_id,required_amount,status) values (?,?,10000,'LOCKED')",auction,buyer);
        return new Fixture(auction,buyer,product);
    }
    private long user(String role) {
        String name="buynow-flow-"+UUID.randomUUID();
        long id=jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?,'x',?) returning user_id",Long.class,name,name+"@example.test");
        jdbc.update("insert into identity.role(role_name) values (?) on conflict(role_name) do nothing",role);
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name=?",id,role);
        return id;
    }
}
