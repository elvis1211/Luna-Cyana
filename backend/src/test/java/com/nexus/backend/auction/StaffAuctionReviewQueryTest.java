package com.nexus.backend.auction;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.nexus.backend.auction.dto.response.AuctionReviewListResponse;
import com.nexus.backend.auction.dto.response.AuctionReviewResponse;
import com.nexus.backend.auction.service.StaffAuctionService;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * Hàng chờ kiểm duyệt chạy trên PostgreSQL thật (JPQL + Flyway V16): sắp xếp theo submitted_at, tìm kiếm, lọc và phân trang.
 * Dữ liệu tự tạo trong transaction rồi rollback; mọi truy vấn đều lọc seller "zqtest" để không lẫn với dữ liệu sẵn có.
 * Mốc ngày (giờ Việt Nam = UTC+7): 2026-03-09T17:00:00Z là 00:00 ngày 10/03.
 */
@SpringBootTest
@Transactional
class StaffAuctionReviewQueryTest {

    private static final String SELLER = "zqtest";

    @Autowired
    private StaffAuctionService service;
    @Autowired
    private JdbcTemplate jdbc;

    private long sellerA;
    private long sellerB;
    private long cat1;
    private long cat2;
    private long warehouse;
    private long a1, a2, a3, a4, a5, draft, r1, r2, approved;

    @BeforeEach
    void seed() {
        sellerA = user("zqtest_alpha");
        sellerB = user("zqtest_beta");
        cat1 = category("ZQTest cat 1");
        cat2 = category("ZQTest cat 2");
        warehouse = jdbc.queryForObject(
                "insert into catalog.warehouse (warehouse_name, warehouse_address) values ('zq', 'zq') returning warehouse_id", Long.class);

        // created_at cố ý ngược thứ tự gửi: a5 tạo sớm nhất nhưng gửi muộn nhất
        a1 = auction("ZQTest Rolex 100%", cat1, "PENDING_REVIEW", "2026-01-01T00:00:00Z", "2026-03-09T16:59:59Z", null, sellerA);
        a2 = auction("ZQTest Omega_X", cat2, "PENDING_REVIEW", "2026-01-02T00:00:00Z", "2026-03-09T17:00:00Z", null, sellerB);
        a3 = auction("ZQTest Seiko", cat1, "PENDING_REVIEW", "2025-01-01T00:00:00Z", "2026-03-09T17:00:00Z", null, sellerA);
        a4 = auction("ZQTest Shared", cat2, "PENDING_REVIEW", "2026-01-03T00:00:00Z", "2026-03-12T16:59:59Z", null, sellerA, sellerB);
        a5 = auction("ZQTest Cartier", cat1, "PENDING_REVIEW", "2020-01-01T00:00:00Z", "2026-03-12T17:00:00Z", null, sellerA);
        draft = auction("ZQTest Draft", cat1, "DRAFT", "2026-01-01T00:00:00Z", null, null, sellerA);
        approved = auction("ZQTest Approved", cat1, "SCHEDULED", "2026-01-01T00:00:00Z", "2026-03-10T05:00:00Z", "2026-03-11T05:00:00Z", sellerA);
        r1 = auction("ZQTest Rejected 1000", cat1, "REJECTED", "2026-01-01T00:00:00Z", "2026-03-10T05:00:00Z", "2026-03-20T05:00:00Z", sellerA);
        r2 = auction("ZQTest OmegaAX", cat2, "REJECTED", "2026-01-01T00:00:00Z", "2026-03-11T05:00:00Z", "2026-03-25T05:00:00Z", sellerB);
    }

    private long user(String name) {
        return jdbc.queryForObject(
                "insert into identity.users (user_name, password, user_mail) values (?, 'x', ?) returning user_id",
                Long.class, name, name + "@example.com");
    }

    private long category(String name) {
        return jdbc.queryForObject("insert into catalog.category (category_name) values (?) returning category_id", Long.class, name);
    }

    /** Tạo sản phẩm (kèm inventory cho từng chủ kho, chủ đầu tiên có user id thấp nhất) và một phiên. */
    private long auction(String productName, long category, String status, String createdAt, String submittedAt, String reviewedAt,
                         long... owners) {
        long product = jdbc.queryForObject(
                "insert into catalog.product (category_id, product_name, price) values (?, ?, 1000) returning product_id",
                Long.class, category, productName);
        for (long owner : owners) {
            jdbc.update("insert into catalog.inventory (user_id, warehouse_id, product_id, total_quantity) values (?, ?, ?, 1)",
                    owner, warehouse, product);
        }
        return jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, status, created_at, submitted_at, reviewed_at)
                values (?, now() + interval '1 day', now() + interval '2 day', 10, 100, ?, ?::timestamptz, ?::timestamptz, ?::timestamptz)
                returning auction_id
                """, Long.class, product, status, createdAt, submittedAt, reviewedAt);
    }

    private List<String> ids(String status, String keyword, String categoryId, String seller, String from, String to) {
        return service.list(status, keyword, categoryId, seller, from, to, 1, 50).data().stream().map(AuctionReviewResponse::auctionId).toList();
    }

    private List<String> expected(long... ids) {
        return java.util.Arrays.stream(ids).mapToObj(String::valueOf).toList();
    }

    @Test
    @DisplayName("Chờ duyệt: theo submitted_at tăng dần (không theo created_at), cùng thời điểm thì auction_id; bỏ nháp/đã duyệt/từ chối")
    void pendingSortedBySubmittedAt() {
        assertEquals(expected(a1, a2, a3, a4, a5), ids(null, null, null, SELLER, null, null));
    }

    @Test
    @DisplayName("Sản phẩm có 2 chủ kho: chỉ 1 dòng, tổng số và phân trang đúng, seller hiển thị là chủ kho id thấp nhất")
    void sharedProductIsNotDuplicated() {
        AuctionReviewListResponse all = service.list(null, null, null, SELLER, null, null, 1, 50);
        assertEquals(5, all.data().size());
        assertEquals(5L, all.pagination().totalItems());
        assertEquals("zqtest_alpha", all.data().stream().filter(r -> r.auctionId().equals(String.valueOf(a4))).findFirst().orElseThrow().sellerName());

        AuctionReviewListResponse page2 = service.list(null, null, null, SELLER, null, null, 2, 2);
        assertEquals(expected(a3, a4), page2.data().stream().map(AuctionReviewResponse::auctionId).toList());
        assertEquals(5L, page2.pagination().totalItems());
        assertEquals(3, page2.pagination().totalPages());
        assertEquals(expected(a5), service.list(null, null, null, SELLER, null, null, 3, 2).data().stream().map(AuctionReviewResponse::auctionId).toList());
        AuctionReviewListResponse beyond = service.list(null, null, null, SELLER, null, null, 4, 2);
        assertTrue(beyond.data().isEmpty());
        assertEquals(5L, beyond.pagination().totalItems());
    }

    @Test
    @DisplayName("submitted_at có trong danh sách (đúng thời điểm) và trong chi tiết")
    void responsesCarrySubmittedAt() {
        AuctionReviewResponse row = service.list(null, "seiko", null, SELLER, null, null, 1, 10).data().get(0);
        assertEquals(OffsetDateTime.parse("2026-03-09T17:00:00Z").toInstant(), row.submittedAt().toInstant());
        assertEquals(OffsetDateTime.parse("2026-03-09T17:00:00Z").toInstant(), service.get(a3).submittedAt().toInstant());
    }

    @Test
    @DisplayName("Từ khoá: ID chính xác (123 / AUC-123), tên không phân biệt hoa thường")
    void keywordById() {
        assertEquals(expected(a2), ids(null, String.valueOf(a2), null, SELLER, null, null));
        assertEquals(expected(a2), ids(null, "AUC-" + a2, null, SELLER, null, null));
        assertEquals(expected(a2), ids(null, "auc-" + String.format("%03d", a2), null, SELLER, null, null));
        assertEquals(expected(a1), ids(null, "ROLEX", null, SELLER, null, null));
        assertEquals(expected(a1, a2, a3, a4, a5), ids(null, "zqtest", null, SELLER, null, null));
        assertEquals(expected(), ids(null, "khong-co-san-pham-nay", null, SELLER, null, null));
    }

    @Test
    @DisplayName("Từ khoá: % và _ là ký tự thường, không phải ký tự đại diện LIKE")
    void keywordWildcardsAreEscaped() {
        assertEquals(expected(a1), ids(null, "100%", null, SELLER, null, null));
        assertEquals(expected(a2), ids(null, "omega_x", null, SELLER, null, null));
        assertEquals(expected(), ids("REJECTED", "omega_x", null, SELLER, null, null), "_ không được khớp 'OmegaAX'");
        assertEquals(expected(r2), ids("REJECTED", "omegaax", null, SELLER, null, null));
        assertEquals(expected(a1), ids(null, "%", null, SELLER, null, null), "chỉ khớp tên có dấu % thật");
        assertEquals(expected(), ids("REJECTED", "100%", null, SELLER, null, null), "100% không được khớp 'Rejected 1000'");
        // Không dùng "1000" trơn: từ khoá toàn số còn khớp theo ID, nên sẽ khớp nhầm r2 khi sequence cấp đúng auction_id 1000
        assertEquals(expected(r1), ids("REJECTED", "rejected 1000", null, SELLER, null, null));
    }

    @Test
    @DisplayName("Danh mục: theo CAT-xxx / số; danh mục không tồn tại: rỗng")
    void categoryFilter() {
        assertEquals(expected(a1, a3, a5), ids(null, null, "CAT-" + String.format("%03d", cat1), SELLER, null, null));
        assertEquals(expected(a2, a4), ids(null, null, String.valueOf(cat2), SELLER, null, null));
        assertEquals(expected(), ids(null, null, "CAT-999999", SELLER, null, null));
    }

    @Test
    @DisplayName("Seller: một phần tên, không phân biệt hoa thường, theo chủ kho đầu tiên của sản phẩm")
    void sellerFilter() {
        assertEquals(expected(a1, a3, a4, a5), ids(null, null, null, "ALPHA", null, null));
        assertEquals(expected(a2), ids(null, null, null, "Beta", null, null));
        assertEquals(expected(), ids(null, null, null, "zqtest_gamma", null, null));
        assertEquals(expected(), ids(null, null, null, "zqtest%", null, null), "% không phải ký tự đại diện");
        assertEquals(expected(a1, a2, a3, a4, a5), ids(null, null, null, "zqtest_", null, null));
    }

    @Test
    @DisplayName("Ngày gửi duyệt theo giờ Việt Nam: 23:59:59 và 00:00:00 hai bên ranh giới, gồm cả hai ngày")
    void submittedDateBoundariesUseVietnamTime() {
        assertEquals(expected(a1), ids(null, null, null, SELLER, null, "2026-03-09"));
        assertEquals(expected(a2, a3, a4, a5), ids(null, null, null, SELLER, "2026-03-10", null));
        assertEquals(expected(a2, a3), ids(null, null, null, SELLER, "2026-03-10", "2026-03-10"));
        assertEquals(expected(a2, a3, a4), ids(null, null, null, SELLER, "2026-03-10", "2026-03-12"));
        assertEquals(expected(a5), ids(null, null, null, SELLER, "2026-03-13", "2026-03-13"));
        assertEquals(expected(a1, a2, a3, a4, a5), ids(null, null, null, SELLER, "2026-03-09", "2026-03-13"));
        assertEquals(expected(), ids(null, null, null, SELLER, "2026-03-14", null));
    }

    @Test
    @DisplayName("Các bộ lọc kết hợp bằng AND")
    void filtersCombine() {
        assertEquals(expected(a3, a5), ids(null, null, "CAT-" + cat1, "alpha", "2026-03-10", null));
        assertEquals(expected(a3), ids(null, "seiko", "CAT-" + cat1, "alpha", "2026-03-10", "2026-03-10"));
        assertEquals(expected(), ids(null, "seiko", "CAT-" + cat2, "alpha", null, null));
        assertEquals(expected(a3), ids(null, "AUC-" + a3, "CAT-" + cat1, "alpha", "2026-03-10", "2026-03-10"));
        assertEquals(expected(), ids(null, "AUC-" + a3, null, "beta", null, null));
    }

    @Test
    @DisplayName("Đã từ chối: mới xử lý lên trước; bộ lọc (kể cả ngày gửi duyệt) áp dụng như chờ duyệt")
    void rejectedListIsFilteredToo() {
        assertEquals(expected(r2, r1), ids("REJECTED", null, null, SELLER, null, null));
        assertEquals(expected(r1), ids("REJECTED", null, null, SELLER, "2026-03-10", "2026-03-10"));
        assertEquals(expected(r2), ids("REJECTED", null, null, "beta", null, null));
        assertEquals(expected(r2), ids("REJECTED", null, "CAT-" + cat2, SELLER, null, null));
        assertEquals(expected(r2, r1), ids("REJECTED", null, null, SELLER, "2026-03-10", "2026-03-11"));
        assertEquals(expected(r1), ids("REJECTED", "AUC-" + r1, null, SELLER, null, null));
    }

    @Test
    @DisplayName("Bộ lọc không ảnh hưởng số liệu tổng (summary) và phiên đã duyệt/nháp không lọt vào danh sách")
    void otherStatusesNeverListed() {
        List<String> everything = ids(null, null, null, SELLER, null, null);
        assertTrue(!everything.contains(String.valueOf(draft)) && !everything.contains(String.valueOf(approved)));
        long pendingBefore = service.summary().pendingReview();
        ids(null, "rolex", null, SELLER, "2026-03-10", "2026-03-10");
        assertEquals(pendingBefore, service.summary().pendingReview());
        assertTrue(pendingBefore >= 5);
    }
}
