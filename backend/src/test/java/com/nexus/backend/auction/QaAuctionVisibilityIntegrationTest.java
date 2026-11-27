package com.nexus.backend.auction;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import java.util.List;
import java.util.UUID;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@Transactional
class QaAuctionVisibilityIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter security;
    @Autowired JwtService jwt;
    MockMvc mvc;
    long auction;
    long buyer;

    @BeforeEach
    void seed() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        String name = UUID.randomUUID().toString();
        buyer = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?,'x',?) returning user_id",
                Long.class, name, name + "@example.test");
        long product = jdbc.queryForObject("insert into catalog.product(category_id,product_name,price,review_status) values ((select min(category_id) from catalog.category),'QA public lot',1000000,'APPROVED') returning product_id", Long.class);
        auction = jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,start_price,bid_increment,reserve_price,status) values (?,now()-interval '1 hour',now()+interval '1 day',1000000,50000,1200000,'ACTIVE') returning auction_id", Long.class, product);
        jdbc.update("insert into trading.bid(user_id,auction_id,bid_amount,status) values (?,?,1050000,'VALID')", buyer, auction);
    }

    @Test
    void guestGetsDetailsThroughBothAliasesWithoutBidLogOrReserve() throws Exception {
        // Phiên có giá Mua ngay: trang Buyer cần giá này để hiện nút Mua ngay
        jdbc.update("update auction.auction set spot_price = 1500000 where auction_id = ?", auction);
        for (String path : List.of("/api/v1/auction/" + auction + "/detail", "/api/v1/auction/detail/" + auction)) {
            mvc.perform(get(path)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.product_name").value("QA public lot"))
                    .andExpect(jsonPath("$.bid_history").doesNotExist())
                    .andExpect(jsonPath("$.reserve_price").doesNotExist());
        }
        mvc.perform(get("/api/v1/auction/auction_detail/" + auction)).andExpect(status().isOk())
                .andExpect(jsonPath("$.buy_now_price").value(1500000));
        mvc.perform(get("/api/v1/auction/" + auction + "/bids")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/bids/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void guestCannotOpenUnapprovedAuction() throws Exception {
        for (String state : List.of("DRAFT", "PENDING_REVIEW", "REJECTED")) {
            jdbc.update("update auction.auction set status=? where auction_id=?", state, auction);
            mvc.perform(get("/api/v1/auction/" + auction + "/detail")).andExpect(status().isNotFound());
        }
    }

    @Test
    void loggedInNonOwnerCannotOpenHiddenAuctionButStaffCan() throws Exception {
        // Phiên ẩn: người mua đã đăng nhập (không phải chủ phiên) cũng nhận 404, không lộ giá sàn / lý do từ chối
        Cookie buyerToken = new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(buyer, List.of("BUYER"), List.of()));
        Cookie staffToken = new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(buyer, List.of("STAFF"), List.of()));
        for (String state : List.of("DRAFT", "PENDING_REVIEW", "REJECTED")) {
            jdbc.update("update auction.auction set status=? where auction_id=?", state, auction);
            for (String path : List.of("/api/v1/auction/" + auction + "/detail", "/api/v1/auction/detail/" + auction)) {
                mvc.perform(get(path).cookie(buyerToken)).andExpect(status().isNotFound());
                mvc.perform(get(path).cookie(staffToken)).andExpect(status().isOk());
            }
        }
    }

    @Test
    void authenticatedBuyerStillGetsBidHistory() throws Exception {
        Cookie token = new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(buyer, List.of("BUYER"), List.of()));
        mvc.perform(get("/api/v1/auction/" + auction + "/detail").cookie(token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.bid_history.length()").value(1));
    }

    @Test
    void unlistedProductLeavesPublicAuctionDiscoveryButRetainsHistory() throws Exception {
        jdbc.update("update catalog.product set status='INACTIVE' where product_id=(select product_id from auction.auction where auction_id=?)",auction);
        mvc.perform(get("/api/v1/auction/auction_list").param("keyword","QA public lot"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        // Keep links usable for participants who need their bid/payment history.
        mvc.perform(get("/api/v1/auction/" + auction + "/detail"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.product_name").value("QA public lot"));
    }
}
