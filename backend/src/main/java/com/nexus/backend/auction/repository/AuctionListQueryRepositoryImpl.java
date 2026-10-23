package com.nexus.backend.auction.repository;

import com.nexus.backend.auction.dto.request.AuctionListFilter;
import com.nexus.backend.common.util.PublicId;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.Tuple;
import jakarta.persistence.TypedQuery;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Ghép câu JPQL theo bộ lọc. Chỉ nối các mệnh đề cố định; mọi giá trị người dùng nhập đều đi qua tham số bind.
 */
public class AuctionListQueryRepositoryImpl implements AuctionListQueryRepository {

    /** Lot ACTIVE kết thúc trong khoảng này được tính là "Ending Soon". */
    static final Duration ENDING_SOON_WINDOW = Duration.ofHours(1);
    /** Lot ACTIVE có từ chừng này bid trở lên được tính là "Most Popular". */
    static final long POPULAR_MIN_BIDS = 30;

    private static final String CURRENT_PRICE = "coalesce(max(b.bidAmount), a.startPrice)";
    private static final String BID_COUNT = "count(b.bidId)";

    private static final String FROM = """
            from Auction a
              join a.product p
              join p.category c
              left join Bid b on b.auction = a and b.status = 'VALID'
            """;
    private static final String GROUP_BY = " group by a.auctionId, a.startPrice, a.status, a.startTime, a.endTime";

    @PersistenceContext
    private EntityManager em;

    /** Phần "from ... where ... group by ... having ..." đã ghép xong cùng tham số bind của nó. */
    private record Filters(String jpql, Map<String, Object> params) {
    }

    @Override
    public ListPage searchLiveAuctions(AuctionListFilter f, OffsetDateTime now) {
        Filters filters = buildFilters(f, now);

        TypedQuery<Tuple> query = em.createQuery(
                "select a.auctionId as id, " + CURRENT_PRICE + " as price, " + BID_COUNT + " as bids "
                        + filters.jpql() + " order by " + orderBy(f.sort()),
                Tuple.class);
        filters.params().forEach(query::setParameter);
        List<ListRow> rows = query
                .setFirstResult((f.page() - 1) * f.pageSize())
                .setMaxResults(f.pageSize())
                .getResultList().stream()
                .map(t -> new ListRow(
                        t.get("id", Long.class),
                        t.get("price", BigDecimal.class),
                        t.get("bids", Long.class)))
                .toList();

        Query countQuery = em.createQuery("select count(*) from (select a.auctionId as id " + filters.jpql() + ") x");
        filters.params().forEach(countQuery::setParameter);
        long total = ((Number) countQuery.getSingleResult()).longValue();

        return new ListPage(rows, total);
    }

    @Override
    public TabCounts countByTab(AuctionListFilter f, OffsetDateTime now) {
        Filters filters = buildFilters(f.withoutTab(), now);
        // Mỗi lot chỉ đếm 1 lần ở subquery (đã lọc giá theo bid cao nhất), rồi chia vào các tab ở query ngoài —
        // điều kiện từng tab giống hệt switch trong buildFilters.
        TypedQuery<Tuple> query = em.createQuery("""
                select
                  sum(case when x.status = 'ACTIVE' then 1 else 0 end) as liveNow,
                  sum(case when x.status = 'ACTIVE' and x.endTime > :tabNow and x.endTime <= :tabSoon then 1 else 0 end) as endingSoon,
                  sum(case when x.status = 'SCHEDULED' then 1 else 0 end) as upcoming,
                  sum(case when x.status = 'ACTIVE' and x.bids >= :tabMinBids then 1 else 0 end) as mostPopular,
                  sum(case when x.status = 'ENDED' then 1 else 0 end) as ended
                from (select a.status as status, a.endTime as endTime, %s as bids %s) x
                """.formatted(BID_COUNT, filters.jpql()), Tuple.class);
        filters.params().forEach(query::setParameter);
        query.setParameter("tabNow", now);
        query.setParameter("tabSoon", now.plus(ENDING_SOON_WINDOW));
        query.setParameter("tabMinBids", POPULAR_MIN_BIDS);

        Tuple t = query.getSingleResult();
        return new TabCounts(
                count(t.get("liveNow")),
                count(t.get("endingSoon")),
                count(t.get("upcoming")),
                count(t.get("mostPopular")),
                count(t.get("ended")));
    }

    @Override
    public PriceRange priceRange(AuctionListFilter f, OffsetDateTime now) {
        Filters filters = buildFilters(f.withoutPrice(), now);
        TypedQuery<Tuple> query = em.createQuery(
                "select min(x.price) as minPrice, max(x.price) as maxPrice, count(*) as total "
                        + "from (select " + CURRENT_PRICE + " as price " + filters.jpql() + ") x",
                Tuple.class);
        filters.params().forEach(query::setParameter);

        Tuple t = query.getSingleResult();
        return new PriceRange(
                t.get("minPrice", BigDecimal.class),
                t.get("maxPrice", BigDecimal.class),
                count(t.get("total")));
    }

    /** Ghép điều kiện lọc dùng chung cho danh sách, đếm tab và khoảng giá. */
    private static Filters buildFilters(AuctionListFilter f, OffsetDateTime now) {
        Map<String, Object> params = new HashMap<>();
        List<String> where = new ArrayList<>();
        List<String> having = new ArrayList<>();

        if (f.tab() == null) {
            where.add("a.status not in ('CANCELLED', 'DRAFT')"); // bản nháp của seller không hiển thị cho người mua
        } else {
            switch (f.tab()) {
                case LIVE_NOW -> where.add("a.status = 'ACTIVE'");
                case ENDING_SOON -> {
                    where.add("a.status = 'ACTIVE' and a.endTime > :now and a.endTime <= :soon");
                    params.put("now", now);
                    params.put("soon", now.plus(ENDING_SOON_WINDOW));
                }
                case UPCOMING -> where.add("a.status = 'SCHEDULED'");
                case MOST_POPULAR -> {
                    where.add("a.status = 'ACTIVE'");
                    having.add(BID_COUNT + " >= :minBids");
                    params.put("minBids", POPULAR_MIN_BIDS);
                }
                case ENDED -> where.add("a.status = 'ENDED'");
            }
        }
        // Act-02: mỗi từ khoá phải khớp ít nhất một trường; "rolex 1971" -> có "rolex" VÀ có "1971"
        for (int i = 0; i < f.keywords().size(); i++) {
            String term = f.keywords().get(i);
            String kw = "kw" + i;
            List<String> anyOf = new ArrayList<>(List.of(
                    "lower(p.productName) like :" + kw + " escape '\\'",
                    "lower(coalesce(p.productBranch, '')) like :" + kw + " escape '\\'",
                    "lower(c.categoryName) like :" + kw + " escape '\\'",
                    "lower(coalesce(p.description, '')) like :" + kw + " escape '\\'"));
            params.put(kw, "%" + escapeLike(term) + "%");
            // Mã lot: "AUC-007", "#007" hoặc "7"
            Long lotId = PublicId.parse(PublicId.AUCTION, term.startsWith("#") ? term.substring(1) : term);
            if (lotId != null) {
                anyOf.add("a.auctionId = :" + kw + "id");
                params.put(kw + "id", lotId);
            }
            where.add("(" + String.join(" or ", anyOf) + ")");
        }
        if (f.categoryId() != null) {
            where.add("c.categoryId = :categoryId");
            params.put("categoryId", f.categoryId());
        }
        if (f.condition() != null) {
            // "Very Good" / "very-good" / "VERY_GOOD" đều khớp VERY_GOOD
            where.add("upper(replace(replace(trim(p.productCondition), ' ', '_'), '-', '_')) = :condition");
            params.put("condition", f.condition().name());
        }
        // Act-03: lọc theo giá hiện tại (bid hợp lệ cao nhất, chưa có bid = giá khởi điểm)
        if (f.minPrice() != null) {
            having.add(CURRENT_PRICE + " >= :minPrice");
            params.put("minPrice", f.minPrice());
        }
        if (f.maxPrice() != null) {
            having.add(CURRENT_PRICE + " <= :maxPrice");
            params.put("maxPrice", f.maxPrice());
        }

        String jpql = FROM
                + (where.isEmpty() ? "" : " where " + String.join(" and ", where))
                + GROUP_BY
                + (having.isEmpty() ? "" : " having " + String.join(" and ", having));
        return new Filters(jpql, params);
    }

    private static String orderBy(AuctionListFilter.Sort sort) {
        return switch (sort) {
            case NEWLY_LISTED -> "a.startTime desc, a.auctionId desc";
            case PRICE_DESC -> CURRENT_PRICE + " desc, a.auctionId";
            case PRICE_ASC -> CURRENT_PRICE + " asc, a.auctionId";
            case MOST_BIDS -> BID_COUNT + " desc, a.auctionId";
            // Đang chạy -> sắp mở -> đã kết thúc; đang chạy/sắp mở: gần nhất trước, đã kết thúc: mới kết thúc trước
            case ENDING_SOONEST -> """
                    case a.status when 'ACTIVE' then 0 when 'SCHEDULED' then 1 else 2 end,
                    case when a.status = 'SCHEDULED' then a.startTime when a.status = 'ACTIVE' then a.endTime end asc nulls last,
                    a.endTime desc, a.auctionId
                    """;
        };
    }

    /** sum() trên tập rỗng trả null. */
    private static long count(Object value) {
        return value == null ? 0 : ((Number) value).longValue();
    }

    private static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
