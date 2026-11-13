package com.nexus.backend.inventory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.inventory.dto.request.UpdateProductRequest;
import com.nexus.backend.inventory.service.SellerInventoryService;
import java.math.BigDecimal;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
class SellerInventorySubmitLockIntegrationTest {
    @Autowired
    private SellerInventoryService service;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private TransactionTemplate transaction;

    @Test
    void updateAndDeleteWaitForPendingReviewToCommit() throws Exception {
        String name = "review-lock-" + UUID.randomUUID();
        long category = jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
        long seller = jdbc.queryForObject("""
                insert into identity.users (user_name, password, user_mail)
                values (?, 'test', ?) returning user_id
                """, Long.class, name, name + "@example.test");
        long warehouse = jdbc.queryForObject("""
                insert into catalog.warehouse (warehouse_name, warehouse_address)
                values (?, 'Test') returning warehouse_id
                """, Long.class, name);
        long product = jdbc.queryForObject("""
                insert into catalog.product (category_id, product_name, price, status, review_status)
                values (?, ?, 1000, 'ACTIVE', 'DRAFT') returning product_id
                """, Long.class, category, name);
        jdbc.update("""
                insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity)
                values (?, ?, ?, 1)
                """, seller, warehouse, product);
        var request = new UpdateProductRequest(String.valueOf(category), "Updated", null, null,
                "Valid description for the product", BigDecimal.valueOf(1000), 1);
        try (var executor = Executors.newFixedThreadPool(3)) {
            var pendingWritten = new CountDownLatch(1);
            var allowCommit = new CountDownLatch(1);
            var writersReady = new CountDownLatch(2);
            var submission = executor.submit(() -> transaction.executeWithoutResult(ignored -> {
                jdbc.update("update catalog.product set review_status = 'PENDING_REVIEW' where product_id = ?", product);
                pendingWritten.countDown();
                await(allowCommit);
            }));
            try {
                await(pendingWritten);
                var update = executor.submit(() -> {
                    writersReady.countDown();
                    return assertThrows(ApiException.class,
                            () -> service.updateProduct(seller, String.valueOf(product), request)).getStatus();
                });
                var delete = executor.submit(() -> {
                    writersReady.countDown();
                    return assertThrows(ApiException.class, () -> service.deleteProduct(seller, product)).getStatus();
                });
                await(writersReady);
                assertThrows(TimeoutException.class, () -> update.get(250, TimeUnit.MILLISECONDS));
                assertThrows(TimeoutException.class, () -> delete.get(250, TimeUnit.MILLISECONDS));
                allowCommit.countDown();
                submission.get(10, TimeUnit.SECONDS);
                assertEquals(HttpStatus.CONFLICT, update.get(10, TimeUnit.SECONDS));
                assertEquals(HttpStatus.CONFLICT, delete.get(10, TimeUnit.SECONDS));
            } finally {
                allowCommit.countDown();
            }
        } finally {
            jdbc.update("delete from catalog.inventory where product_id = ?", product);
            jdbc.update("delete from catalog.product where product_id = ?", product);
            jdbc.update("delete from catalog.warehouse where warehouse_id = ?", warehouse);
            jdbc.update("delete from identity.users where user_id = ?", seller);
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            assertTrue(latch.await(10, TimeUnit.SECONDS), "Timed out waiting for concurrent test transaction");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AssertionError(ex);
        }
    }
}
