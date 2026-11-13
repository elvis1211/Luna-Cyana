package com.nexus.backend.product;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * Migration V26 trên PostgreSQL local (Flyway). Mọi dữ liệu tạo trong transaction của test rồi rollback.
 * Postgres huỷ cả transaction sau lỗi đầu tiên, nên mỗi lệnh bị DB từ chối nằm ở một test riêng.
 */
@SpringBootTest
@Transactional
class ProductReviewMigrationTest {

    @Autowired
    private JdbcTemplate jdbc;

    private long category() {
        return jdbc.queryForObject("select min(category_id) from catalog.category", Long.class);
    }

    /** reviewStatusSql / salesChannelSql là literal SQL đã có dấu nháy (vd "'APPROVED'"), null = không truyền cột. */
    private long insertProduct(String reviewStatusSql, String salesChannelSql) {
        String cols = (reviewStatusSql == null ? "" : ", review_status") + (salesChannelSql == null ? "" : ", sales_channel");
        String vals = (reviewStatusSql == null ? "" : ", " + reviewStatusSql) + (salesChannelSql == null ? "" : ", " + salesChannelSql);
        return jdbc.queryForObject(
                "insert into catalog.product (category_id, product_name, price" + cols + ") "
                        + "values (?, 'zq-test-product', 1000" + vals + ") returning product_id",
                Long.class, category());
    }

    private long reviewer() {
        String name = "zq-reviewer-" + System.nanoTime();
        return jdbc.queryForObject(
                "insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.com");
    }

    @Test
    @DisplayName("Sản phẩm mới không nói review_status thì mặc định DRAFT")
    void newProductDefaultsToDraft() {
        long id = insertProduct(null, null);
        assertEquals("DRAFT", jdbc.queryForObject(
                "select review_status from catalog.product where product_id = ?", String.class, id));
    }

    @Test
    @DisplayName("AC-04: sales_channel nhận DIRECT_SALE và CONSIGNMENT")
    void salesChannelAcceptsValidValues() {
        for (String channel : List.of("DIRECT_SALE", "CONSIGNMENT")) {
            long id = insertProduct(null, "'" + channel + "'");
            assertEquals(channel, jdbc.queryForObject(
                    "select sales_channel from catalog.product where product_id = ?", String.class, id));
        }
    }

    @Test
    @DisplayName("AC-04: sales_channel giá trị khác bị DB từ chối")
    void salesChannelRejectsOtherValues() {
        assertThrows(DataIntegrityViolationException.class, () -> insertProduct(null, "'AUCTION'"));
    }

    @Test
    @DisplayName("review_status giá trị ngoài 4 trạng thái bị DB từ chối")
    void reviewStatusRejectsOtherValues() {
        assertThrows(DataIntegrityViolationException.class, () -> insertProduct("'PUBLISHED'", null));
    }

    @Test
    @DisplayName("product_review_history: APPROVED không cần lý do")
    void historyApproveNeedsNoReason() {
        long product = insertProduct("'PENDING_REVIEW'", null);
        jdbc.update("insert into catalog.product_review_history (product_id, decision, reviewer_id) values (?, 'APPROVED', ?)",
                product, reviewer());
        assertEquals(1L, jdbc.queryForObject(
                "select count(*) from catalog.product_review_history where product_id = ?", Long.class, product));
    }

    @Test
    @DisplayName("product_review_history: REJECTED không có lý do bị DB từ chối")
    void historyRejectWithoutReasonIsRejected() {
        long product = insertProduct("'PENDING_REVIEW'", null);
        long reviewer = reviewer();
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update(
                "insert into catalog.product_review_history (product_id, decision, reviewer_id) values (?, 'REJECTED', ?)",
                product, reviewer));
    }

    @Test
    @DisplayName("product_revision: mỗi sản phẩm tối đa 1 bản sửa đang PENDING_REVIEW")
    void onlyOnePendingRevisionPerProduct() {
        long product = insertProduct("'APPROVED'", null);
        jdbc.update("insert into catalog.product_revision (product_id, payload) values (?, '{\"price\": 2000}'::jsonb)", product);
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update(
                "insert into catalog.product_revision (product_id, payload) values (?, '{\"price\": 3000}'::jsonb)", product));
    }

    @Test
    @DisplayName("product_revision: bản cũ đã APPROVED không chặn bản sửa mới")
    void resolvedRevisionDoesNotBlockNewOne() {
        long product = insertProduct("'APPROVED'", null);
        jdbc.update("insert into catalog.product_revision (product_id, status, payload) values (?, 'APPROVED', '{}'::jsonb)", product);
        jdbc.update("insert into catalog.product_revision (product_id, payload) values (?, '{}'::jsonb)", product);
        assertNotNull(jdbc.queryForObject(
                "select revision_id from catalog.product_revision where product_id = ? and status = 'PENDING_REVIEW'",
                Long.class, product));
    }
}
