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

    /** Cửa sổ thời gian (ngày) để đếm bid / view / watchlist cho Trending Score. */
    static final int TRENDING_WINDOW_DAYS = 7;
    /** Trọng số Trending Score — tổng = 1.0. */
    static final BigDecimal TRENDING_W_BID = new BigDecimal("0.40");
    static final BigDecimal TRENDING_W_VIEW = new BigDecimal("0.30");
    static final BigDecimal TRENDING_W_WATCH = new BigDecimal("0.20");
    static final BigDecimal TRENDING_W_GROWTH = new BigDecimal("0.10");

    /**
     * Native SQL (PostgreSQL) vì cần CTE + window function mà JPQL không hỗ trợ.
     * - Bid Activity: số bid VALID trong cửa sổ; Recent Growth: (bid 24h gần nhất - bid 24h liền trước) / bid 24h liền trước, kẹp 0..1.
     * - View Count: auction.auction_view; Watchlist Adds: trading.watchlist (cùng cửa sổ).
     * - Mỗi thành phần chia cho giá trị lớn nhất trong các lot ACTIVE để về thang 0..1 (max = 0 -> 0 điểm).
     * - Hoà điểm: nhiều bid hơn trước, rồi kết thúc sớm hơn, rồi auction_id nhỏ hơn.
     */
    private static final String TRENDING_SQL = """
            with cand as (
                select a.auction_id, a.start_price, a.end_time
                from auction.auction a
                join catalog.product p on p.product_id=a.product_id
                where a.status = 'ACTIVE' and p.status = 'ACTIVE'
            ),
            bid_stats as (
                select b.auction_id,
                       count(*)                                                                   as bids_total,
                       max(b.bid_amount)                                                          as highest_bid,
                       count(*) filter (where b.bid_time >= now() - (cast(:windowDays as integer) * interval '1 day')) as bids_window,
                       count(*) filter (where b.bid_time >= now() - interval '24 hours')           as bids_24h,
                       count(*) filter (where b.bid_time >= now() - interval '48 hours'
                                          and b.bid_time <  now() - interval '24 hours')           as bids_prev_24h
                from trading.bid b
                join cand c on c.auction_id = b.auction_id
                where b.status = 'VALID'
                group by b.auction_id
            ),
            view_stats as (
                select v.auction_id, count(*) as views_window
                from auction.auction_view v
                join cand c on c.auction_id = v.auction_id
                where v.viewed_at >= now() - (cast(:windowDays as integer) * interval '1 day')
                group by v.auction_id
            ),
            watch_stats as (
                select w.auction_id, count(*) as watch_window
                from trading.watchlist w
                join cand c on c.auction_id = w.auction_id
                where w.created_at >= now() - (cast(:windowDays as integer) * interval '1 day')
                group by w.auction_id
            ),
            raw as (
                select c.auction_id,
                       c.end_time,
                       coalesce(bs.bids_total, 0)                          as bids_total,
                       coalesce(bs.highest_bid, c.start_price)             as current_price,
                       coalesce(bs.bids_window, 0)                         as bids_window,
                       coalesce(vs.views_window, 0)                        as views_window,
                       coalesce(ws.watch_window, 0)                        as watch_window,
                       least(1, cast(greatest(coalesce(bs.bids_24h, 0) - coalesce(bs.bids_prev_24h, 0), 0) as numeric)
                                / greatest(coalesce(bs.bids_prev_24h, 0), 1)) as growth
                from cand c
                left join bid_stats bs   on bs.auction_id = c.auction_id
                left join view_stats vs  on vs.auction_id = c.auction_id
                left join watch_stats ws on ws.auction_id = c.auction_id
            )
            select r.auction_id, r.current_price, r.bids_total
            from raw r
            order by
                (  cast(:wBid as numeric)    * coalesce(cast(r.bids_window  as numeric) / nullif(max(r.bids_window)  over (), 0), 0)
                 + cast(:wView as numeric)   * coalesce(cast(r.views_window as numeric) / nullif(max(r.views_window) over (), 0), 0)
                 + cast(:wWatch as numeric)  * coalesce(cast(r.watch_window as numeric) / nullif(max(r.watch_window) over (), 0), 0)
                 + cast(:wGrowth as numeric) * r.growth ) desc,
                r.bids_total desc,
                r.end_time asc,
                r.auction_id asc
            limit :limit
            """;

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
    public List<SearchDoc> searchDocs() {
        return em.createQuery("""
                        select a.auctionId as id, p.productName as name, p.productBranch as branch,
                               c.categoryName as category, p.description as description
                        from Auction a join a.product p join p.category c
                        where a.status not in ('CANCELLED', 'DRAFT', 'PENDING_REVIEW', 'REJECTED')
                          and p.status = 'ACTIVE'
                        order by a.auctionId
                        """, Tuple.class)
                .getResultList().stream()
                .map(t -> new SearchDoc(
                        t.get("id", Long.class),
                        t.get("name", String.class),
                        t.get("branch", String.class),
                        t.get("category", String.class),
                        t.get("description", String.class)))
                .toList();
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

    @Override
    public List<ListRow> searchTrending(int limit) {
        Query query = em.createNativeQuery(TRENDING_SQL)
                .setParameter("windowDays", TRENDING_WINDOW_DAYS)
                .setParameter("wBid", TRENDING_W_BID)
                .setParameter("wView", TRENDING_W_VIEW)
                .setParameter("wWatch", TRENDING_W_WATCH)
                .setParameter("wGrowth", TRENDING_W_GROWTH)
                .setParameter("limit", limit);
        @SuppressWarnings("unchecked")
        List<Object[]> rows = query.getResultList();
        return rows.stream()
                .map(r -> new ListRow(((Number) r[0]).longValue(), (BigDecimal) r[1], ((Number) r[2]).longValue()))
                .toList();
    }

    /** Ghép điều kiện lọc dùng chung cho danh sách, đếm tab và khoảng giá. */
    private static Filters buildFilters(AuctionListFilter f, OffsetDateTime now) {
        Map<String, Object> params = new HashMap<>();
        List<String> where = new ArrayList<>();
        List<String> having = new ArrayList<>();
        where.add("p.status = 'ACTIVE'");

        if (f.tab() == null) {
            where.add("a.status not in ('CANCELLED', 'DRAFT', 'PENDING_REVIEW', 'REJECTED')"); // phiên chưa được duyệt không hiển thị cho người mua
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
                case UNSOLD -> where.add("a.status = 'UNSOLD'");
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
        if (f.sellerId() != null) {
            // Trang cửa hàng: lot của người bán = chủ dòng tồn kho của sản phẩm (bảng product không có cột chủ)
            where.add("exists (select 1 from Inventory inv where inv.product = p and inv.user.userId = :sellerId)");
            params.put("sellerId", f.sellerId());
        }
        if ("PREMIUM".equals(f.serviceType())) {
            where.add("a.serviceType = 'PREMIUM'");
        } else if ("ONLINE".equals(f.serviceType())) {
            where.add("(a.serviceType is null or a.serviceType <> 'PREMIUM')");
        }
        if (f.onlyAuctionIds() != null) {
            // Danh sách rỗng: dùng id không tồn tại để "in ()" vẫn hợp lệ và không trả gì
            where.add("a.auctionId in :onlyIds");
            params.put("onlyIds", f.onlyAuctionIds().isEmpty() ? List.of(-1L) : f.onlyAuctionIds());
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
            // RELEVANCE: service sắp lại theo điểm BM25; thứ tự DB chỉ dùng để phân xử khi bằng điểm.
            // Đang chạy -> sắp mở -> đã kết thúc; đang chạy/sắp mở: gần nhất trước, đã kết thúc: mới kết thúc trước
            case ENDING_SOONEST, RELEVANCE -> """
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
