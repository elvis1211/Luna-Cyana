package com.nexus.backend.reputation;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.security.AuthCookieFactory;
import com.nexus.backend.common.security.JwtService;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;

/** Commits immutable history for concurrency tests. Run on an explicitly supplied disposable DB only. */
@EnabledIfEnvironmentVariable(named = "REPUTATION_TEST_DB_URL", matches = ".+")
@SpringBootTest(properties = "spring.datasource.url=${REPUTATION_TEST_DB_URL}")
class ReputationMutationIntegrationTest {
    @Autowired ReputationService service;
    @Autowired JdbcTemplate jdbc;
    @Autowired TransactionTemplate tx;
    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter security;
    @Autowired JwtService jwt;

    private long user() {
        return tx.execute(s -> {
            String name = UUID.randomUUID().toString();
            long id = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail,rating) values (?,'x',?,4.75) returning user_id", Long.class, name, name + "@example.test");
            for (String role : List.of("BUYER", "SELLER")) {
                jdbc.update("insert into identity.role(role_name) values (?) on conflict(role_name) do nothing", role);
                jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name=?", id, role);
            }
            return id;
        });
    }
    private ReputationService.ChangeResult change(long user, ReputationRole role, int delta, String event) {
        return tx.execute(s -> service.changeScore(user, role, delta, event, "AUCTION", "AUC-42", event));
    }
    private BigDecimal score(long user, String role) {
        return jdbc.queryForObject("select score from identity.reputation_score where user_id=? and role=?", BigDecimal.class, user, role);
    }
    private int count(long user) {
        return jdbc.queryForObject("select count(*) from identity.reputation_history where user_id=?", Integer.class, user);
    }

    @Test
    void requiresCallerTransaction() {
        assertThrows(IllegalTransactionStateException.class,
                () -> service.changeScore(user(), ReputationRole.BUYER, -20, "overdue", "AUCTION", "AUC-42", "overdue-42"));
    }

    @Test
    void sameEventChangesBuyerOnlyOnceAndRejectsConflictingRetry() {
        long id = user();
        var first = change(id, ReputationRole.BUYER, -20, "winner-overdue");
        var retry = change(id, ReputationRole.BUYER, -20, "winner-overdue");
        assertTrue(first.created());
        assertFalse(retry.created());
        assertEquals(first.history().historyId(), retry.history().historyId());
        assertEquals(0, score(id, "BUYER").compareTo(new BigDecimal("80")));
        assertEquals(0, score(id, "SELLER").compareTo(new BigDecimal("100")));
        assertEquals(1, count(id));
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class,
                () -> change(id, ReputationRole.BUYER, -10, "winner-overdue")).getStatus());
        assertEquals(1, count(id));
    }

    @Test
    void callerFailureRollsBackScoreAndHistoryTogether() {
        long id = user();
        assertThrows(IllegalStateException.class, () -> tx.executeWithoutResult(s -> {
            service.changeScore(id, ReputationRole.BUYER, -20, "rollback", "AUCTION", "AUC-42", "rollback");
            throw new IllegalStateException("Caller failed after adjustment");
        }));
        assertEquals(0, score(id, "BUYER").compareTo(new BigDecimal("100")));
        assertEquals(0, count(id));
    }

    @Test
    void historyCannotBeUpdatedDeletedOrTruncated() {
        long id = user();
        change(id, ReputationRole.BUYER, -20, "immutable");
        assertThrows(DataAccessException.class, () -> jdbc.update("update identity.reputation_history set reason='changed' where user_id=?", id));
        assertThrows(DataAccessException.class, () -> jdbc.update("delete from identity.reputation_history where user_id=?", id));
        assertThrows(DataAccessException.class, () -> jdbc.execute("truncate identity.reputation_history"));
        assertEquals(1, count(id));
    }

    @Test
    void concurrentDuplicatePenaltyIsRecordedExactlyOnce() throws Exception {
        long id = user();
        try (var workers = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            Callable<ReputationService.ChangeResult> call = () -> {
                assertTrue(start.await(5, TimeUnit.SECONDS));
                return change(id, ReputationRole.BUYER, -20, "same-event");
            };
            var a = workers.submit(call);
            var b = workers.submit(call);
            start.countDown();
            assertNotEquals(a.get(10, TimeUnit.SECONDS).created(), b.get(10, TimeUnit.SECONDS).created());
        }
        assertEquals(1, count(id));
        assertEquals(0, score(id, "BUYER").compareTo(new BigDecimal("80")));
    }

    @Test
    void concurrentDifferentEventsDoNotLoseUpdates() throws Exception {
        long id = user();
        try (var workers = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            var a = workers.submit(() -> { assertTrue(start.await(5, TimeUnit.SECONDS)); return change(id, ReputationRole.BUYER, -20, "first"); });
            var b = workers.submit(() -> { assertTrue(start.await(5, TimeUnit.SECONDS)); return change(id, ReputationRole.BUYER, -10, "second"); });
            start.countDown();
            assertTrue(a.get(10, TimeUnit.SECONDS).created());
            assertTrue(b.get(10, TimeUnit.SECONDS).created());
        }
        assertEquals(2, count(id));
        assertEquals(0, score(id, "BUYER").compareTo(new BigDecimal("70")));
    }

    @Test
    void readdingRoleNeverResetsTheScoreAndScoreStaysWithinZeroAndHundred() {
        long id = user();
        // v0.8 BR-REP-01: trần 100, sàn 0; delta ghi vào sổ cái là phần điểm thực sự thay đổi
        change(id, ReputationRole.BUYER, -120, "below-zero");
        assertFalse(change(id, ReputationRole.SELLER, 5, "above-hundred").created());
        jdbc.update("delete from identity.role_user where user_id=? and role_id=(select role_id from identity.role where role_name='SELLER')", id);
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name='SELLER'", id);
        assertEquals(0, score(id, "BUYER").compareTo(BigDecimal.ZERO));
        assertEquals(0, score(id, "SELLER").compareTo(new BigDecimal("100")));
        assertEquals(-100, jdbc.queryForObject("select delta from identity.reputation_history where user_id=? and role='BUYER'", Integer.class, id));
        assertEquals(0, jdbc.queryForObject("select rating from identity.users where user_id=?", BigDecimal.class, id).compareTo(new BigDecimal("4.75")));
    }

    @Test
    void apiPaginatesOnlyTheAuthenticatedOwnersHistoryAndSeparatesRoles() throws Exception {
        long id = user();
        long other = user();
        change(id, ReputationRole.BUYER, -20, "own-first");
        change(id, ReputationRole.BUYER, -10, "own-second");
        change(id, ReputationRole.SELLER, -5, "own-third"); // v0.8: trần 100 nên dùng điểm trừ
        change(other, ReputationRole.BUYER, -30, "other-private");
        var mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        Cookie mine = new Cookie(AuthCookieFactory.ACCESS_COOKIE, jwt.createAccessToken(id, List.of("BUYER", "SELLER"), List.of()));
        mvc.perform(get("/api/v1/reputation/me").cookie(mine).param("user_id", String.valueOf(other)).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.pagination.total_items").value(3))
                .andExpect(jsonPath("$.pagination.total_pages").value(3)).andExpect(jsonPath("$.history[0].reason").value("own-third"));
        mvc.perform(get("/api/v1/reputation/me").cookie(mine).param("page", "2").param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.history[0].reason").value("own-second"));
        mvc.perform(get("/api/v1/reputation/me").cookie(mine).param("role", "SELLER"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.scores.length()").value(1))
                .andExpect(jsonPath("$.scores[0].score").value(95)).andExpect(jsonPath("$.pagination.total_items").value(1));
    }

    @Test
    void rejectsEmptyReasonObjectAndEventAndZeroDeltaWithoutWritingHistory() {
        long id = user();
        assertThrows(IllegalArgumentException.class, () -> tx.executeWithoutResult(s -> service.changeScore(id, ReputationRole.BUYER, 0, "x", "AUCTION", "AUC-1", "event")));
        assertThrows(IllegalArgumentException.class, () -> tx.executeWithoutResult(s -> service.changeScore(id, ReputationRole.BUYER, -20, " ", "AUCTION", "AUC-1", "event")));
        assertThrows(IllegalArgumentException.class, () -> tx.executeWithoutResult(s -> service.changeScore(id, ReputationRole.BUYER, -20, "x", "AUCTION", " ", "event")));
        assertThrows(IllegalArgumentException.class, () -> tx.executeWithoutResult(s -> service.changeScore(id, ReputationRole.BUYER, -20, "x", "AUCTION", "AUC-1", " ")));
        assertEquals(0, count(id));
    }
}
