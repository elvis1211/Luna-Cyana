package com.nexus.backend.reputation;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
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
class ReputationContractIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter security;
    @Autowired JwtService jwt;
    MockMvc mvc;

    @BeforeEach
    void setup() { mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build(); }

    private long user(String... roles) {
        String name = UUID.randomUUID().toString();
        long id = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail,rating) values (?,'x',?,4.75) returning user_id",
                Long.class, name, name + "@example.test");
        for (String role : roles) {
            jdbc.update("insert into identity.role(role_name) values (?) on conflict(role_name) do nothing", role);
            jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name=?", id, role);
        }
        return id;
    }

    private Cookie token(long id, String... roles) {
        return new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(id, List.of(roles), List.of()));
    }

    @Test
    void membershipsStartAtOneHundredWithoutChangingFiveStarRating() {
        long id = user("BUYER", "SELLER");
        assertEquals(2, jdbc.queryForObject("select count(*) from identity.reputation_score where user_id=? and score=100", Integer.class, id));
        assertEquals(0, new BigDecimal("4.75").compareTo(jdbc.queryForObject("select rating from identity.users where user_id=?", BigDecimal.class, id)));
        assertEquals(0, jdbc.queryForObject("select count(*) from identity.reputation_history where user_id=?", Integer.class, id));
    }

    @Test
    void buyerAndSellerCanOnlyReadTheirOwnScoresAndHistory() throws Exception {
        long owner = user("BUYER", "SELLER");
        long other = user("BUYER");
        mvc.perform(get("/api/v1/reputation/me").cookie(token(owner, "BUYER", "SELLER"))
                        .param("user_id", String.valueOf(other)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.scores.length()").value(2))
                .andExpect(jsonPath("$.history.length()").value(0))
                .andExpect(jsonPath("$.pagination.page").value(1));
        mvc.perform(get("/api/v1/reputation/me").cookie(token(owner, "SELLER")).param("role", "SELLER"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.scores[0].role").value("SELLER"));
        mvc.perform(get("/api/v1/reputation/me").cookie(token(other, "BUYER")).param("role", "SELLER"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/reputation/" + owner).cookie(token(other, "BUYER"))).andExpect(status().isNotFound());
    }

    @Test
    void unauthenticatedAndStaffUsersAreBlocked() throws Exception {
        mvc.perform(get("/api/v1/reputation/me")).andExpect(status().isUnauthorized());
        long staff = user("STAFF");
        mvc.perform(get("/api/v1/reputation/me").cookie(token(staff, "STAFF"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/reputation/me").cookie(token(staff, "BUYER"))).andExpect(status().isForbidden());
    }

    @Test
    void validatesPaginationAndRole() throws Exception {
        long buyer = user("BUYER");
        Cookie token = token(buyer, "BUYER");
        for (String value : List.of("0", "-1")) {
            mvc.perform(get("/api/v1/reputation/me").cookie(token).param("page", value)).andExpect(status().isBadRequest());
        }
        for (String value : List.of("0", "101")) {
            mvc.perform(get("/api/v1/reputation/me").cookie(token).param("size", value)).andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/v1/reputation/me").cookie(token).param("role", "STAFF")).andExpect(status().isBadRequest());
    }
}
