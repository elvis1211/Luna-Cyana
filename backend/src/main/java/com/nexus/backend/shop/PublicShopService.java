package com.nexus.backend.shop;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Trang cửa hàng công khai của một người bán (khách và Buyer đều xem được): tên, ảnh, điểm uy tín vai trò Seller,
 * đánh giá và số liệu bán hàng. Danh sách sản phẩm / phiên lấy qua product_list?sellerId= và auction_list?seller_id=
 * để dùng chung lọc, sắp xếp, phân trang. Không trả email, số điện thoại, địa chỉ.
 */
@Service
public class PublicShopService {

    /** Số đánh giá gần nhất trả kèm hồ sơ */
    static final int RECENT_REVIEWS = 10;

    /** Lot của người bán = chủ dòng tồn kho của sản phẩm (bảng product không có cột chủ) */
    private static final String OWNS_PRODUCT = "exists (select 1 from catalog.inventory i where i.product_id = %s and i.user_id = ?)";

    private final JdbcTemplate jdbc;

    public PublicShopService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> profile(String sellerId) {
        Long id = PublicId.parse(PublicId.USER, sellerId);
        if (id == null || id < 1) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Seller not found");
        }
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select u.user_name, u.created_at, p.full_name, p.avatar_url
                from identity.users u
                left join identity.profile p on p.user_id = u.user_id
                where u.user_id = ? and not u.is_locked
                  and exists (select 1 from identity.role_user ru join identity.role r on r.role_id = ru.role_id
                              where ru.user_id = u.user_id and r.role_name = 'SELLER')""", id);
        if (rows.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Seller not found");
        }
        Map<String, Object> u = rows.get(0);
        String fullName = (String) u.get("full_name");
        String name = fullName != null && !fullName.isBlank() ? fullName.trim() : (String) u.get("user_name");

        BigDecimal reputation = jdbc.query("select score from identity.reputation_score where user_id = ? and role = 'SELLER'",
                rs -> rs.next() ? rs.getBigDecimal(1) : null, id);
        Map<String, Object> rating = jdbc.queryForList("select avg_score, review_count from identity.user_rating where user_id = ?", id)
                .stream().findFirst().orElse(Map.of());
        int reviewCount = rating.get("review_count") == null ? 0 : ((Number) rating.get("review_count")).intValue();

        // Sản phẩm Mua trên sàn đang bán (cùng điều kiện với product_list) và phiên đang/sắp diễn ra
        long productCount = count("select count(*) from catalog.product p where p.review_status = 'APPROVED'"
                + " and p.sales_channel = 'DIRECT_SALE' and p.status = 'ACTIVE' and " + OWNS_PRODUCT.formatted("p.product_id")
                // Chỉ đếm sản phẩm còn hàng, khớp với danh sách Mua trên sàn
                + " and exists (select 1 from catalog.inventory st where st.product_id = p.product_id"
                + " and st.total_quantity - st.reserved_quantity - st.unavailable_quantity > 0)", id);
        long auctionCount = count("select count(*) from auction.auction a where a.status in ('SCHEDULED', 'ACTIVE') and "
                + OWNS_PRODUCT.formatted("a.product_id"), id);
        long sold = count("select count(*) from auction.auction a where a.status = 'ENDED' and a.winner_id is not null and "
                + OWNS_PRODUCT.formatted("a.product_id"), id);
        long closed = count("select count(*) from auction.auction a where a.status in ('ENDED', 'UNSOLD') and "
                + OWNS_PRODUCT.formatted("a.product_id"), id);
        long completedSales = count(
                "select count(*) from commerce.orders o where o.seller_id = ? and o.order_status in ('DELIVERED', 'COMPLETED')", id);
        long consigned = count("select count(*) from ops.consignment c where c.seller_id = ?", id);

        List<Map<String, Object>> reviews = jdbc.query("""
                select r.score, r.comment, r.created_at, coalesce(nullif(trim(p.full_name), ''), u.user_name) as reviewer
                from identity.user_review r
                join identity.users u on u.user_id = r.reviewer_id
                left join identity.profile p on p.user_id = r.reviewer_id
                where r.reviewee_id = ?
                order by r.created_at desc
                limit ?""", (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("reviewer", maskName(rs.getString("reviewer")));
            m.put("rating", rs.getInt("score"));
            m.put("comment", rs.getString("comment") == null ? "" : rs.getString("comment"));
            m.put("date", rs.getObject("created_at", OffsetDateTime.class).toInstant().toString());
            return m;
        }, id, RECENT_REVIEWS);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("seller_id", PublicId.format(PublicId.USER, id));
        out.put("name", name);
        out.put("avatar_url", u.get("avatar_url"));
        out.put("member_since", ((java.sql.Timestamp) u.get("created_at")).toInstant().toString());
        out.put("reputation_score", reputation == null ? null : reputation.stripTrailingZeros());
        out.put("rating", reviewCount == 0 ? null : rating.get("avg_score"));
        out.put("review_count", reviewCount);
        out.put("product_count", productCount);
        out.put("auction_count", auctionCount);
        out.put("completed_sales", completedSales);
        out.put("sold_count", sold);
        out.put("consigned_count", consigned);
        out.put("sell_through_rate", closed == 0 ? null
                : BigDecimal.valueOf(sold).divide(BigDecimal.valueOf(closed), 4, RoundingMode.HALF_UP));
        out.put("reviews", reviews);
        return out;
    }

    private long count(String sql, long id) {
        Long n = jdbc.queryForObject(sql, Long.class, id);
        return n == null ? 0 : n;
    }

    /** "Nguyễn Văn An" -> "N***n": người để lại đánh giá không bị lộ tên đầy đủ */
    static String maskName(String name) {
        if (name == null || name.isBlank()) {
            return "Người mua";
        }
        String n = name.trim();
        return n.length() <= 2 ? n.charAt(0) + "***" : n.charAt(0) + "***" + n.charAt(n.length() - 1);
    }
}
