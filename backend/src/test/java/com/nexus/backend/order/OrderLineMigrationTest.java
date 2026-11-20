package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/** Requires an empty disposable database. Checks upgrade of existing orders, not a fresh schema alone. */
@EnabledIfEnvironmentVariable(named = "ORDER_MIGRATION_TEST_DB_URL", matches = ".+")
class OrderLineMigrationTest {
    @Test
    void legacyPaidAndFailedOrdersKeepCountsMoneyIdentityAndAllSellers() {
        var ds = new DriverManagerDataSource(System.getenv("ORDER_MIGRATION_TEST_DB_URL"),
                System.getenv().getOrDefault("SPRING_DATASOURCE_USERNAME", "postgres"),
                System.getenv().getOrDefault("SPRING_DATASOURCE_PASSWORD", ""));
        var jdbc = new JdbcTemplate(ds);
        assertFalse(jdbc.queryForObject("select to_regclass('public.flyway_schema_history') is not null", Boolean.class));
        Flyway.configure().dataSource(ds).locations("classpath:db/migration").target("34").load().migrate();
        jdbc.update("insert into catalog.category(category_name) values ('Order upgrade QA')");
        long buyer = user(jdbc, "buyer"), first = user(jdbc, "first"), second = user(jdbc, "second");
        long vault = jdbc.queryForObject("insert into catalog.warehouse(warehouse_name,warehouse_address) values ('Upgrade','QA') returning warehouse_id", Long.class);
        long paid = order(jdbc, buyer, first, "PAID"), failed = order(jdbc, buyer, first, "FAILED");
        long stockA = product(jdbc, first, vault, "first"), stockB = product(jdbc, second, vault, "second");
        long stockC = product(jdbc, first, vault, "failed"), stockD = product(jdbc, second, vault, "unknown");
        long lotA = line(jdbc, paid, stockA, false, true), lotB = line(jdbc, paid, stockB, true, true);
        long lotC = line(jdbc, failed, stockC, true, false);
        line(jdbc, failed, stockD, false, false);
        // Malformed old JSON must not abort an upgrade or be guessed to be another auction.
        jdbc.update("update trading.order_product set product_snapshot='{\"lot_number\":\"not-a-number\"}' where inventory_id=?", stockD);
        Flyway.configure().dataSource(ds).locations("classpath:db/migration").load().migrate();

        assertEquals(2, jdbc.queryForObject("select count(*) from commerce.orders", Integer.class));
        assertEquals(4, jdbc.queryForObject("select count(*) from trading.order_product", Integer.class));
        assertEquals(2, jdbc.queryForObject("select count(*) from commerce.auction_settlement", Integer.class));
        assertEquals(0, new BigDecimal("260000").compareTo(jdbc.queryForObject("select sum(total_amount) from commerce.orders", BigDecimal.class)));
        assertNull(jdbc.queryForObject("select seller_id from commerce.orders where order_id=?", Long.class, paid));
        assertNull(jdbc.queryForObject("select seller_id from commerce.orders where order_id=?", Long.class, failed));
        assertEquals(first, jdbc.queryForObject("select seller_id from trading.order_product where inventory_id=?", Long.class, stockA));
        assertEquals(second, jdbc.queryForObject("select seller_id from trading.order_product where inventory_id=?", Long.class, stockB));
        assertEquals(lotA, jdbc.queryForObject("select auction_id from trading.order_product where inventory_id=?", Long.class, stockA));
        assertEquals(lotB, jdbc.queryForObject("select auction_id from trading.order_product where inventory_id=?", Long.class, stockB));
        assertEquals(lotC, jdbc.queryForObject("select auction_id from trading.order_product where inventory_id=?", Long.class, stockC));
        assertEquals("BUY_NOW", jdbc.queryForObject("select source_type from trading.order_product where inventory_id=?", String.class, stockC));
        assertNull(jdbc.queryForObject("select auction_id from trading.order_product where inventory_id=?", Long.class, stockD));
        assertEquals("PAID", jdbc.queryForObject("select payment_status from commerce.orders where order_id=?", String.class, paid));
        assertEquals("UNPAID", jdbc.queryForObject("select payment_status from commerce.orders where order_id=?", String.class, failed));
    }

    private long user(JdbcTemplate jdbc, String name) {
        return jdbc.queryForObject("insert into identity.users(user_name,password,user_mail) values (?,'x',?) returning user_id", Long.class, name, name + "@order.test");
    }

    private long order(JdbcTemplate jdbc, long buyer, long seller, String status) {
        long address = jdbc.queryForObject("insert into identity.user_address(user_id,receiver_name,receiver_phone,province,district,ward,street_detail) values (?,'QA','0900000000','HCM','Q1','P1','QA') returning address_id", Long.class, buyer);
        return jdbc.queryForObject("insert into commerce.orders(user_id,address_id,seller_id,order_status,payment_status,total_amount) values (?,?,?,?,?,130000) returning order_id",
                Long.class, buyer, address, seller, status, status.equals("PAID") ? "PAID" : "UNPAID");
    }

    private long product(JdbcTemplate jdbc, long seller, long vault, String name) {
        long product = jdbc.queryForObject("insert into catalog.product(category_id,product_name,price) values ((select min(category_id) from catalog.category),?,100000) returning product_id", Long.class, name);
        return jdbc.queryForObject("insert into catalog.inventory(user_id,warehouse_id,product_id,total_quantity) values (?,?,?,1) returning inventory_id", Long.class, seller, vault, product);
    }

    private long line(JdbcTemplate jdbc, long order, long stock, boolean buyNow, boolean settled) {
        long product = jdbc.queryForObject("select product_id from catalog.inventory where inventory_id=?", Long.class, stock);
        long lot = jdbc.queryForObject("insert into auction.auction(product_id,start_time,end_time,bid_increment,start_price,status,closed_by_buy_now) values (?,now()-interval '3 hours',now()-interval '2 hours',1000,100000,'ENDED',?) returning auction_id", Long.class, product, buyNow);
        jdbc.update("insert into trading.order_product(order_id,product_id,inventory_id,quantity,unit_price,product_snapshot) values (?,?,?,1,100000,jsonb_build_object('lot_number',?::text))", order, product, stock, Long.toString(lot));
        if (settled) jdbc.update("insert into commerce.auction_settlement(auction_id,product_id,order_id) values (?,?,?)", lot, product, order);
        return lot;
    }
}
