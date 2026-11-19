package com.nexus.backend.common.config;

import java.util.Map;
import java.util.Locale;
import com.nexus.backend.task.TaskTypes;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(name = "app.seed.staff.enabled", havingValue = "true")
public class DevStaffSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DevStaffSeeder.class);
    private static final String PREFIX = "SCRUM-520 ";
    private static final Map<String, String> SAMPLE_TYPES = Map.of(
            TaskTypes.AUCTION, TaskTypes.AUCTION_REVIEW, TaskTypes.OPERATIONS, TaskTypes.INBOUND_RECEIVE,
            TaskTypes.SUPPORT, TaskTypes.SUPPORT_REQUEST, TaskTypes.FINANCE, TaskTypes.PAYOUT_APPROVAL);

    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    private final String password;

    public DevStaffSeeder(JdbcTemplate jdbc, PasswordEncoder encoder,
                          @Value("${app.seed.staff.password:${STAFF_SEED_PASSWORD:Abc@1234}}") String password) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        jdbc.query("select pg_advisory_xact_lock(520)", (rs, row) -> 0);
        String hash = encoder.encode(password);
        account("admin", "ADMIN", null, hash);
        jdbc.update("insert into identity.role(role_name) values ('SELLER') on conflict(role_name) do nothing");
        account("seller.scrum540", "SELLER", null, hash);
        for (String group : TaskTypes.QUEUES) {
            account("staff." + group.toLowerCase(Locale.ROOT), "STAFF", group, hash);
        }

        if (!Boolean.TRUE.equals(jdbc.queryForObject("""
                select to_regclass('ops.staff_task') is not null
                    and to_regclass('catalog.product_revision') is not null
                """, Boolean.class))) {
            log.warn("SCRUM-520: accounts are ready; task fixtures require V25 and V26");
            return;
        }

        for (int i = 1; i <= 3; i++) {
            long product = product(PREFIX + "Review product " + i, "PENDING_REVIEW");
            task("REVIEW", TaskTypes.PRODUCT_REVIEW, "PRODUCT", product);
        }
        for (int i = 1; i <= 3; i++) {
            long auction = auction(i);
            task("AUCTION", SAMPLE_TYPES.get("AUCTION"), "AUCTION", auction);
            task("OPERATIONS", SAMPLE_TYPES.get("OPERATIONS"), "INBOUND", 520000L + i);
            task("SUPPORT", SAMPLE_TYPES.get("SUPPORT"), "SUPPORT", 520000L + i);
            task("FINANCE", SAMPLE_TYPES.get("FINANCE"), "PAYOUT", 520000L + i);
        }
    }

    private void account(String name, String role, String group, String hash) {
        // The manual seed already uses the username "admin"; isolate this fixture by email and username.
        String username = "ADMIN".equals(role) ? "admin.scrum520" : name;
        var created = jdbc.queryForList("""
                insert into identity.users(user_name, user_mail, password, is_verified, is_locked)
                values (?, ?, ?, true, false) on conflict (user_mail) do nothing returning user_id
                """, Long.class, username, name + "@nexus.test", hash);
        if (created.isEmpty()) {
            return;
        }
        long id = created.getFirst();
        if (jdbc.update("""
                insert into identity.role_user(user_id, role_id)
                select ?, role_id from identity.role where role_name = ?
                """, id, role) != 1) {
            throw new IllegalStateException("Missing fixture role " + role);
        }
        if (group != null) {
            jdbc.update("insert into identity.staff_group_member(user_id, group_code) values (?, ?)", id, group);
        }
    }

    private long product(String name, String reviewStatus) {
        var existing = jdbc.queryForList("select product_id from catalog.product where product_name = ?",
                Long.class, name);
        if (!existing.isEmpty()) {
            ensureOwner(existing.getFirst());
            return existing.getFirst();
        }
        long id = jdbc.queryForObject("""
                insert into catalog.product(category_id, product_name, description, price, status,
                    review_status, sales_channel, submitted_at)
                values ((select min(category_id) from catalog.category where status = 'ACTIVE'), ?,
                    'Synthetic product for the Sprint 4 QA matrix.', 150000, 'ACTIVE', ?, 'DIRECT_SALE', now())
                returning product_id
                """, Long.class, name, reviewStatus);
        ensureOwner(id);
        return id;
    }

    /** Repair ownerless fixtures on rerun; never replace an actual seller's inventory. */
    private void ensureOwner(long productId) {
        if (Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from catalog.inventory where product_id=?)",
                Boolean.class, productId))) return;
        Long warehouse = jdbc.queryForObject("select min(warehouse_id) from catalog.warehouse", Long.class);
        if (warehouse == null) {
            warehouse = jdbc.queryForObject("insert into catalog.warehouse(warehouse_name,warehouse_address) values ('Nexus QA Warehouse','QA fixture') returning warehouse_id", Long.class);
        }
        jdbc.update("""
                insert into catalog.inventory(user_id,warehouse_id,product_id,sku,total_quantity)
                select user_id,?,?,?,1 from identity.users where user_mail='seller.scrum540@nexus.test'
                """, warehouse, productId, "QA-STAFF-" + productId);
    }

    private long auction(int index) {
        long product = product(PREFIX + "Auction product " + index, "APPROVED");
        var existing = jdbc.queryForList("select auction_id from auction.auction where product_id = ?", Long.class, product);
        if (!existing.isEmpty()) {
            return existing.getFirst();
        }
        return jdbc.queryForObject("""
                insert into auction.auction(product_id, start_time, end_time, bid_increment, start_price, status, submitted_at)
                values (?, now() + interval '7 days', now() + interval '8 days', 10000, 100000, 'PENDING_REVIEW', now())
                returning auction_id
                """, Long.class, product);
    }

    private void task(String queue, String type, String refType, long refId) {
        jdbc.update("""
                insert into ops.staff_task(queue, task_type, ref_type, ref_id, status)
                select ?, ?, ?, ?, 'OPEN'
                where not exists (
                    select 1 from ops.staff_task where task_type = ? and ref_type = ? and ref_id = ?
                )
                """, queue, type, refType, refId, type, refType, refId);
    }
}
