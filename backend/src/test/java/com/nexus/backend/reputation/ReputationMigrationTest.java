package com.nexus.backend.reputation;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/** Explicit empty disposable database required: this test upgrades V30 plus genuine legacy points to V31. */
@EnabledIfEnvironmentVariable(named = "REPUTATION_MIGRATION_TEST_DB_URL", matches = ".+")
class ReputationMigrationTest {
    @Test
    void upgradePreservesLegacyPointsAndRatingsAndInitializesOnlyBuyerSellerRoles() {
        String url = System.getenv("REPUTATION_MIGRATION_TEST_DB_URL");
        String user = System.getenv().getOrDefault("SPRING_DATASOURCE_USERNAME", "postgres");
        String password = System.getenv().getOrDefault("SPRING_DATASOURCE_PASSWORD", "");
        var dataSource = new DriverManagerDataSource(url, user, password);
        var jdbc = new JdbcTemplate(dataSource);
        assertFalse(jdbc.queryForObject("select to_regclass('public.flyway_schema_history') is not null", Boolean.class),
                "Use a fresh empty database for the migration test");
        Flyway.configure().dataSource(dataSource).locations("classpath:db/migration").target("30").load().migrate();
        jdbc.execute("alter table identity.users add column reputation_score numeric(18,2)");
        for (String role : new String[]{"BUYER", "SELLER"}) {
            jdbc.update("insert into identity.role(role_name) values (?) on conflict(role_name) do nothing", role);
        }
        long legacy = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail,rating,reputation_score) values ('legacy','x','legacy@example.test',4.75,137.25) returning user_id", Long.class);
        long fresh = jdbc.queryForObject("insert into identity.users(user_name,password,user_mail,rating) values ('fresh','x','fresh@example.test',3.50) returning user_id", Long.class);
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name in ('BUYER','SELLER')", legacy);
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name='BUYER'", fresh);
        Flyway.configure().dataSource(dataSource).locations("classpath:db/migration").load().migrate();
        assertEquals(2, jdbc.queryForObject("select count(*) from identity.reputation_score where user_id=? and initial_score=137.25 and score=137.25", Integer.class, legacy));
        assertEquals(0, new BigDecimal("100").compareTo(jdbc.queryForObject("select score from identity.reputation_score where user_id=? and role='BUYER'", BigDecimal.class, fresh)));
        assertEquals(0, new BigDecimal("4.75").compareTo(jdbc.queryForObject("select rating from identity.users where user_id=?", BigDecimal.class, legacy)));
        jdbc.update("insert into identity.role_user(user_id,role_id) select ?,role_id from identity.role where role_name='SELLER'", fresh);
        assertEquals(2, jdbc.queryForObject("select count(*) from identity.reputation_score where user_id=? and score=100", Integer.class, fresh));
        assertEquals(0, jdbc.queryForObject("select count(*) from identity.reputation_history", Integer.class));
    }
}
