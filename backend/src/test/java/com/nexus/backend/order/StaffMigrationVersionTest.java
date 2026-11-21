package com.nexus.backend.order;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

@EnabledIfEnvironmentVariable(named = "STAFF_MIGRATION_TEST_DB_URL", matches = ".+")
class StaffMigrationVersionTest {
    @TempDir Path legacy;

    @Test
    void alreadyAppliedStaffV35CanUpgradeWithoutRerunningStaffSql() throws Exception {
        var ds = new DriverManagerDataSource(System.getenv("STAFF_MIGRATION_TEST_DB_URL"),
                System.getenv().getOrDefault("SPRING_DATASOURCE_USERNAME", "postgres"),
                System.getenv().getOrDefault("SPRING_DATASOURCE_PASSWORD", ""));
        var jdbc = new JdbcTemplate(ds);
        assertFalse(jdbc.queryForObject("select to_regclass('public.flyway_schema_history') is not null", Boolean.class));
        Path resources = Path.of("src/main/resources/db/migration");
        try (var files = Files.list(resources)) {
            for (Path source : files.filter(p -> Integer.parseInt(p.getFileName().toString().split("_", 2)[0].substring(1)) < 35).toList()) {
                Files.copy(source, legacy.resolve(source.getFileName()));
            }
        }
        Files.copy(resources.resolve("V38__staff_operations.sql"), legacy.resolve("V35__staff_operations.sql"));
        Flyway.configure().dataSource(ds).locations("filesystem:" + legacy.toAbsolutePath()).load().migrate();
        Integer checksum = jdbc.queryForObject("select checksum from public.flyway_schema_history where version='35'", Integer.class);
        int permissions = jdbc.queryForObject("select count(*) from identity.permission", Integer.class);
        jdbc.update("insert into catalog.warehouse(warehouse_name,warehouse_address) values ('Migration sentinel','Preserve me')");

        String normalization = new ClassPathResource("db/maintenance/resolve_staff_v35_collision.sql").getContentAsString(StandardCharsets.UTF_8);
        jdbc.execute(normalization);
        jdbc.execute(normalization); // the opt-in history repair is idempotent
        Flyway.configure().dataSource(ds).locations("classpath:db/migration").outOfOrder(true).load().migrate();
        assertEquals(checksum, jdbc.queryForObject("select checksum from public.flyway_schema_history where version='38'", Integer.class));
        assertEquals("V38__staff_operations.sql", jdbc.queryForObject("select script from public.flyway_schema_history where version='38'", String.class));
        assertEquals(1, jdbc.queryForObject("select count(*) from public.flyway_schema_history where description='staff operations'", Integer.class));
        assertEquals("V35__order_line_identity.sql", jdbc.queryForObject("select script from public.flyway_schema_history where version='35'", String.class));
        assertEquals(permissions, jdbc.queryForObject("select count(*) from identity.permission", Integer.class));
        assertEquals(1, jdbc.queryForObject("select count(*) from catalog.warehouse where warehouse_name='Migration sentinel'", Integer.class));
        jdbc.execute(normalization); // also safe once the complete schema is present
        Flyway.configure().dataSource(ds).locations("classpath:db/migration").load().validate();
    }
}
