package com.nexus.backend.user;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import com.nexus.backend.user.dto.ProfileResponse;
import com.nexus.backend.user.service.ProfileService;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** BR-REP-01: tài khoản Buyer / Seller mới có 100 điểm uy tín; hồ sơ trả điểm uy tín riêng, không lẫn với điểm đánh giá sao. */
@SpringBootTest
@Transactional
class ProfileReputationIntegrationTest {

    @Autowired ProfileService profiles;
    @Autowired JdbcTemplate jdbc;

    private long user(String role) {
        jdbc.update("insert into identity.role (role_name) values (?) on conflict (role_name) do nothing", role);
        String name = "zq-rep-" + UUID.randomUUID().toString().substring(0, 12);
        long id = jdbc.queryForObject("insert into identity.users (user_name, password, user_mail, is_verified) values (?, 'x', ?, true) returning user_id",
                Long.class, name, name + "@example.test");
        jdbc.update("insert into identity.role_user (role_id, user_id) select role_id, ? from identity.role where role_name = ?", id, role);
        return id;
    }

    @Test
    void newBuyerAndSellerStartAtOneHundredReputation() {
        ProfileResponse buyer = profiles.get(user("BUYER"));
        assertEquals(0, new BigDecimal("100").compareTo(buyer.reputation().get("BUYER")));
        assertFalse(buyer.reputation().containsKey("SELLER"));

        ProfileResponse seller = profiles.get(user("SELLER"));
        assertEquals(0, new BigDecimal("100").compareTo(seller.reputation().get("SELLER")));
    }
}
