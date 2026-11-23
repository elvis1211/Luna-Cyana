package com.nexus.backend.staffops.session;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.AuditAction;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.util.BidIncrements;
import com.nexus.backend.common.util.DepositAmounts;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsSettings;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Array;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Lên lịch phiên nhiều lô và danh sách phiên của Staff AUCTION (SCRUM-554 AC-02).
 * Xuất bản phiên tạo một auction.auction SCHEDULED cho mỗi lô (hồ sơ ký gửi đã trả phí / đã nhập kho),
 * giá khởi điểm + Reserve (bắt buộc, BR-AUC-01) lấy từ đề xuất Seller đã đồng ý, bước giá theo % (tối thiểu 5%).
 * Cửa sổ chống chốt giá phút chót dùng cấu hình chung app.auction.anti-sniping (lưu cấu hình phiên để hiển thị).
 */
@Service
public class StaffSessionService {

    private static final BigDecimal MIN_PERCENT = new BigDecimal("5");
    private static final BigDecimal DEPOSIT_RATE = new BigDecimal("0.10");

    /**
     * Bước giá trong báo giá (VND) quy ra % Starting (10 chữ số thập phân, như cột auction.bid_increment_percent),
     * không thấp hơn 5% (v0.8 mục 6.2). Phòng đấu giá tính lại bước = làm tròn lên (Starting × %), nên chọn mức %
     * làm tròn xuống trước để bước tính lại đúng bằng số Seller đã đồng ý; chỉ khi không khớp mới thử làm tròn lên.
     */
    static BigDecimal incrementPercent(BigDecimal start, BigDecimal proposedIncrement) {
        if (proposedIncrement == null || start == null || start.signum() <= 0) {
            return MIN_PERCENT;
        }
        BigDecimal exact = proposedIncrement.multiply(new BigDecimal("100"));
        BigDecimal down = exact.divide(start, 10, RoundingMode.DOWN).max(MIN_PERCENT);
        if (BidIncrements.fromStartingPrice(start, down).compareTo(proposedIncrement) == 0) {
            return down;
        }
        BigDecimal up = exact.divide(start, 10, RoundingMode.UP).max(MIN_PERCENT);
        return BidIncrements.fromStartingPrice(start, up).compareTo(proposedIncrement) == 0 ? up : down;
    }

    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final OpsSettings settings;
    private final Duration snipeWindow;
    private final Duration snipeExtension;
    private final ObjectMapper json = new ObjectMapper();

    public StaffSessionService(com.nexus.backend.staffops.common.OpsJdbc opsJdbc, AuditService audit, OpsSettings settings,
                               @Value("${app.auction.anti-sniping.window:10m}") Duration snipeWindow,
                               @Value("${app.auction.anti-sniping.extension:3m}") Duration snipeExtension) {
        this.jdbc = opsJdbc.template();
        this.audit = audit;
        this.settings = settings;
        this.snipeWindow = snipeWindow;
        this.snipeExtension = snipeExtension;
    }

    // ------------------------------------------------------------------ khởi tạo

    @Transactional(readOnly = true)
    public Map<String, Object> setup(long staffId) {
        List<Map<String, Object>> drafts = jdbc.queryForList("select * from ops.auction_session where created_by = ? and status = 'DRAFT'", staffId);
        Map<String, Object> draft = drafts.isEmpty() ? null : toDraft(drafts.get(0));
        return map(
                "draft", draft,
                "draft_id", drafts.isEmpty() ? null : Ops.id(Ops.SESSION, ((Number) drafts.get(0).get("session_id")).longValue()),
                "saved_at", drafts.isEmpty() ? null : drafts.get(0).get("updated_at"),
                "defaults", defaults(),
                "categories", jdbc.queryForList("select category_name from catalog.category where status = 'ACTIVE' order by category_name", String.class),
                "eligible_lots", eligibleLots().values().stream().map(l -> {
                    Map<String, Object> copy = new LinkedHashMap<>(l);
                    copy.keySet().removeIf(k -> k.startsWith("_"));
                    return copy;
                }).toList(),
                "deposit_rate_options", List.of(DEPOSIT_RATE),
                "lot_target", settings.lotTarget);
    }

    private Map<String, Object> defaults() {
        OffsetDateTime start = OffsetDateTime.now(Ops.VN).plusDays(3).withHour(19).withMinute(0).withSecond(0).withNano(0);
        return map(
                "name", "",
                "categories", List.of(),
                "foreword", "",
                "starts_at", start,
                "ends_at", start.plusDays(3),
                "anti_snipe", map("enabled", true, "window_seconds", snipeWindow.toSeconds(),
                        "extend_minutes", snipeExtension.toMinutes(), "max_extensions", 0),
                "deposit_rate", DEPOSIT_RATE,
                "lot_ids", List.of());
    }

    /** Hồ sơ đã trả phí (Online) / đã nhập kho (Premium) / yêu cầu đấu giá lại, chưa gắn phiên, có đề xuất đã đồng ý */
    private Map<Long, Map<String, Object>> eligibleLots() {
        Map<Long, Map<String, Object>> lots = new LinkedHashMap<>();
        jdbc.query("""
                select c.consignment_id, c.product_id, c.relist_request, p.product_name, p.description, cat.category_name,
                       pp.starting_price, pp.reserve_price, pp.estimate_low, pp.estimate_high, pp.bid_increment, pp.buy_now_price,
                       (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                        order by i.is_primary desc, i.display_order, i.image_id limit 1) as image_url
                from ops.consignment c
                join catalog.product p on p.product_id = c.product_id
                join catalog.category cat on cat.category_id = p.category_id
                join lateral (select * from ops.consignment_proposal x where x.consignment_id = c.consignment_id and x.status = 'ACCEPTED'
                              order by x.version desc limit 1) pp on true
                where (c.status = 'FEE_PAID' and c.service_type = 'ONLINE')
                   or c.status = 'VERIFIED'
                   or (c.status in ('UNSOLD', 'NOT_COMPLETED') and c.relist_request is not null)
                order by c.updated_at, c.consignment_id""", rs -> {
            long id = rs.getLong("consignment_id");
            BigDecimal reserve = rs.getBigDecimal("reserve_price");
            String relist = rs.getString("relist_request");
            if (relist != null) {
                Map<?, ?> r = json.readValue(relist, Map.class);
                if ("CUSTOM".equals(r.get("reserve_option")) && r.get("reserve_price") != null) {
                    reserve = new BigDecimal(r.get("reserve_price").toString()).max(rs.getBigDecimal("starting_price"));
                }
            }
            Map<String, Object> lot = new LinkedHashMap<>();
            lot.put("consignment_id", Ops.id(Ops.CONSIGNMENT, id));
            lot.put("title", rs.getString("product_name"));
            lot.put("image_url", rs.getString("image_url") == null ? "" : rs.getString("image_url"));
            lot.put("category", rs.getString("category_name"));
            lot.put("note", rs.getString("description") == null ? "" : rs.getString("description"));
            lot.put("opening_bid", rs.getBigDecimal("starting_price"));
            lot.put("reserve_price", reserve);
            lot.put("estimate_low", rs.getBigDecimal("estimate_low"));
            lot.put("estimate_high", rs.getBigDecimal("estimate_high"));
            BigDecimal start = rs.getBigDecimal("starting_price");
            BigDecimal percent = incrementPercent(start, rs.getBigDecimal("bid_increment"));
            lot.put("bid_increment", BidIncrements.fromStartingPrice(start, percent));
            lot.put("bid_increment_percent", percent);
            lot.put("deposit", DepositAmounts.of(start));
            lot.put("buy_now_price", rs.getBigDecimal("buy_now_price"));
            lot.put("_product_id", rs.getLong("product_id"));
            lot.put("_buy_now", rs.getBigDecimal("buy_now_price"));
            lots.put(id, lot);
        });
        return lots;
    }

    // ------------------------------------------------------------------ nháp & xuất bản

    @Transactional
    public Map<String, Object> saveDraft(long staffId, Map<String, Object> body) {
        Draft d = Draft.parse(body, false);
        String settingsJson = json.writeValueAsString(d.settings());
        List<Long> existing = jdbc.queryForList("select session_id from ops.auction_session where created_by = ? and status = 'DRAFT' for update",
                Long.class, staffId);
        long id;
        if (existing.isEmpty()) {
            id = jdbc.queryForObject("""
                    insert into ops.auction_session (name, categories, foreword, starts_at, ends_at, settings, lot_ids, status, created_by)
                    values (?, ?, ?, ?, ?, ?::jsonb, ?, 'DRAFT', ?) returning session_id""", Long.class,
                    d.name(), textArray(d.categories()), d.foreword(), d.startsAt(), d.endsAt(), settingsJson, longArray(d.lotIds()), staffId);
        } else {
            id = existing.get(0);
            jdbc.update("""
                    update ops.auction_session set name = ?, categories = ?, foreword = ?, starts_at = ?, ends_at = ?, settings = ?::jsonb,
                           lot_ids = ?, updated_at = now() where session_id = ?""",
                    d.name(), textArray(d.categories()), d.foreword(), d.startsAt(), d.endsAt(), settingsJson, longArray(d.lotIds()), id);
        }
        OffsetDateTime saved = jdbc.queryForObject("select updated_at from ops.auction_session where session_id = ?", OffsetDateTime.class, id);
        return map("draft_id", Ops.id(Ops.SESSION, id), "saved_at", saved, "status", "DRAFT", "session_id", null);
    }

    /** POST /staff/auction/sessions: xuất bản & lên lịch, audit AUCTION_SCHEDULED cho từng lô (cùng transaction) */
    @Transactional
    public Map<String, Object> publish(long staffId, Map<String, Object> body) {
        Draft d = Draft.parse(body, true);
        if (!d.startsAt().isAfter(Ops.now())) {
            throw Ops.badRequest("starts_at must be in the future");
        }
        // Khoá các hồ sơ theo thứ tự id để hai Staff xuất bản cùng lô không tạo hai phiên
        List<Long> ids = d.lotIds().stream().sorted().toList();
        for (Long id : ids) {
            jdbc.queryForList("select consignment_id from ops.consignment where consignment_id = ? for update", Long.class, id);
        }
        Map<Long, Map<String, Object>> eligible = eligibleLots();
        for (Long id : ids) {
            if (!eligible.containsKey(id)) {
                throw Ops.conflict("Lot " + Ops.id(Ops.CONSIGNMENT, id) + " is not eligible for scheduling");
            }
        }
        String settingsJson = json.writeValueAsString(d.settings());
        List<Long> draft = jdbc.queryForList("select session_id from ops.auction_session where created_by = ? and status = 'DRAFT' for update",
                Long.class, staffId);
        long sessionId;
        if (draft.isEmpty()) {
            sessionId = jdbc.queryForObject("""
                    insert into ops.auction_session (name, categories, foreword, starts_at, ends_at, settings, lot_ids, status, created_by, published_at)
                    values (?, ?, ?, ?, ?, ?::jsonb, ?, 'SCHEDULED', ?, now()) returning session_id""", Long.class,
                    d.name(), textArray(d.categories()), d.foreword(), d.startsAt(), d.endsAt(), settingsJson, longArray(d.lotIds()), staffId);
        } else {
            sessionId = draft.get(0);
            jdbc.update("""
                    update ops.auction_session set name = ?, categories = ?, foreword = ?, starts_at = ?, ends_at = ?, settings = ?::jsonb,
                           lot_ids = ?, status = 'SCHEDULED', published_at = now(), updated_at = now() where session_id = ?""",
                    d.name(), textArray(d.categories()), d.foreword(), d.startsAt(), d.endsAt(), settingsJson, longArray(d.lotIds()), sessionId);
        }
        boolean antiSnipe = !Boolean.FALSE.equals(((Map<?, ?>) d.settings().get("anti_snipe")).get("enabled"));
        for (Long id : d.lotIds()) {
            Map<String, Object> lot = eligible.get(id);
            BigDecimal start = (BigDecimal) lot.get("opening_bid");
            BigDecimal percent = (BigDecimal) lot.get("bid_increment_percent");
            BigDecimal increment = (BigDecimal) lot.get("bid_increment");
            long auctionId = jdbc.queryForObject("""
                    insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, bid_increment_percent,
                        reserve_price, spot_price, status, extended_bidding, submitted_at, reviewed_by, reviewed_at, session_id)
                    values (?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, now(), ?, now(), ?) returning auction_id""", Long.class,
                    lot.get("_product_id"), d.startsAt(), d.endsAt(), increment, start, percent, lot.get("reserve_price"),
                    lot.get("_buy_now"), antiSnipe, staffId, sessionId);
            jdbc.update("update ops.consignment set status = 'SCHEDULED', auction_id = ?, relist_request = null, updated_at = now() where consignment_id = ?",
                    auctionId, id);
            jdbc.update("""
                    update ops.staff_task set status = 'DONE', closed_at = now(), result = 'SCHEDULED', lease_expires_at = null,
                           assignee_id = coalesce(assignee_id, ?), claimed_at = coalesce(claimed_at, now())
                    where ref_type = 'CONSIGNMENT' and ref_id = ? and status in ('OPEN', 'IN_PROGRESS')""", staffId, id);
            audit.record(staffId, AuditAction.AUCTION_SCHEDULED, "AUCTION", PublicId.format(PublicId.AUCTION, auctionId), null, null, null,
                    map("session_id", Ops.id(Ops.SESSION, sessionId), "consignment_id", Ops.id(Ops.CONSIGNMENT, id),
                            "start_price", start, "reserve_price", lot.get("reserve_price"), "bid_increment", increment,
                            "deposit", DepositAmounts.of(start), "starts_at", d.startsAt(), "ends_at", d.endsAt()));
        }
        return map("draft_id", Ops.id(Ops.SESSION, sessionId), "saved_at", Ops.now(), "status", "SCHEDULED",
                "session_id", Ops.id(Ops.SESSION, sessionId));
    }

    // ------------------------------------------------------------------ danh sách phiên

    @Transactional(readOnly = true)
    public Map<String, Object> list(String tab, String q, String status, String kind, String sort, Integer page, Integer size) {
        String t = Ops.oneOf(tab == null ? "ALL" : tab, "tab", List.of("ALL", "LIVE", "UPCOMING", "ENDED"));
        String st = Ops.oneOf(status, "status", List.of("LIVE", "LOCKED", "PREPARING", "CLOSED", "SETTLED"));
        String k = Ops.oneOf(kind, "kind", List.of("REGULAR", "SPECIAL"));
        String s = Ops.oneOf(sort == null ? "RECENT" : sort, "sort", List.of("RECENT", "VALUE_DESC"));
        int p = Ops.page(page);
        int sz = Ops.size(size);
        String keyword = Ops.blankToNull(q);
        OffsetDateTime now = Ops.now();
        List<Map<String, Object>> sessions = new ArrayList<>();
        for (Map<String, Object> row : jdbc.queryForList("""
                select s.*, coalesce(pr.full_name, u.user_name) as host_name from ops.auction_session s
                join identity.users u on u.user_id = s.created_by left join identity.profile pr on pr.user_id = s.created_by
                where s.status = 'SCHEDULED'""")) {
            sessions.add(sessionItem(row, now));
        }
        List<Map<String, Object>> filtered = sessions.stream()
                .filter(m -> Ops.matches(keyword, (String) m.get("name"), (String) m.get("category_label"), (String) m.get("host_name")))
                .filter(m -> st == null || st.equals(m.get("status")))
                .filter(m -> k == null || k.equals(m.get("kind")))
                .toList();
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("ALL", filtered.size());
        counts.put("LIVE", filtered.stream().filter(m -> tabOf((String) m.get("status")).equals("LIVE")).count());
        counts.put("UPCOMING", filtered.stream().filter(m -> tabOf((String) m.get("status")).equals("UPCOMING")).count());
        counts.put("ENDED", filtered.stream().filter(m -> tabOf((String) m.get("status")).equals("ENDED")).count());
        List<Map<String, Object>> rows = new ArrayList<>(filtered.stream().filter(m -> "ALL".equals(t) || t.equals(tabOf((String) m.get("status")))).toList());
        rows.sort("VALUE_DESC".equals(s)
                ? Comparator.comparing((Map<String, Object> m) -> (BigDecimal) m.get("total_opening")).reversed()
                : Comparator.comparing((Map<String, Object> m) -> (OffsetDateTime) m.get("starts_at")).reversed());
        OffsetDateTime today = Ops.startOfTodayVn();
        OffsetDateTime monthStart = today.withDayOfMonth(1);
        long endedLots = jdbc.queryForObject("select count(*) from auction.auction where session_id is not null and status = 'ENDED' and closed_at >= ?", Long.class, monthStart);
        long soldLots = jdbc.queryForObject("select count(*) from auction.auction where session_id is not null and status = 'ENDED' and winner_id is not null and closed_at >= ?", Long.class, monthStart);
        BigDecimal opening = sessions.stream().filter(m -> !((OffsetDateTime) m.get("starts_at")).isBefore(monthStart))
                .map(m -> (BigDecimal) m.get("total_opening")).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal hammer = jdbc.queryForObject("select coalesce(sum(hammer_price), 0) from auction.auction where session_id is not null and status = 'ENDED' and closed_at >= ?",
                BigDecimal.class, monthStart);
        long totalTasks = jdbc.queryForObject("select count(*) from ops.staff_task where task_type = 'CONSIGNMENT_REQUEST' and created_at >= ?", Long.class, monthStart);
        long doneTasks = jdbc.queryForObject("select count(*) from ops.staff_task where task_type = 'CONSIGNMENT_REQUEST' and status = 'DONE' and created_at >= ?", Long.class, monthStart);
        Map<String, Object> kpis = map(
                "live_now", sessions.stream().filter(m -> "LIVE".equals(m.get("status"))).count(),
                "sessions_today", sessions.stream().filter(m -> !((OffsetDateTime) m.get("starts_at")).isBefore(today)
                        && ((OffsetDateTime) m.get("starts_at")).isBefore(today.plusDays(1))).count(),
                "lots_waiting_week", eligibleLots().size(),
                "appraisal_complete_rate", totalTasks == 0 ? 1.0 : (double) doneTasks / totalTasks,
                "opening_total", opening,
                "opening_growth", 0,
                "hammer_rate", endedLots == 0 ? 0 : (double) soldLots / endedLots,
                "hammer_target", 0);
        return map(
                "kpis", kpis,
                "month_label", "Tháng " + OffsetDateTime.now(Ops.VN).getMonthValue() + "/" + OffsetDateTime.now(Ops.VN).getYear(),
                "month_expected_revenue", hammer.multiply(settings.commissionAuction).setScale(0, RoundingMode.HALF_UP),
                "counts", counts,
                "data", Ops.slice(rows, p, sz),
                "pagination", Ops.pagination(p, sz, rows.size()));
    }

    private Map<String, Object> sessionItem(Map<String, Object> row, OffsetDateTime now) {
        long sessionId = ((Number) row.get("session_id")).longValue();
        List<Map<String, Object>> lots = jdbc.queryForList("""
                select a.auction_id, a.status, a.start_price, a.hammer_price, a.winner_id, a.end_time, a.settlement_status, p.product_name,
                       coalesce((select max(b.bid_amount) from trading.bid b where b.auction_id = a.auction_id and b.status = 'VALID'), a.start_price) as current_price,
                       (select i.image_url from catalog.product_image i where i.product_id = p.product_id
                        order by i.is_primary desc, i.display_order, i.image_id limit 1) as image_url
                from auction.auction a join catalog.product p on p.product_id = a.product_id
                where a.session_id = ? order by a.auction_id""", sessionId);
        OffsetDateTime starts = (OffsetDateTime) row.get("starts_at");
        boolean live = lots.stream().anyMatch(l -> "ACTIVE".equals(l.get("status")));
        boolean ended = !lots.isEmpty() && lots.stream().allMatch(l -> List.of("ENDED", "CANCELLED").contains(l.get("status")));
        boolean settled = ended && lots.stream().allMatch(l -> l.get("winner_id") == null || "COMPLETED".equals(l.get("settlement_status")));
        String status = live ? "LIVE" : ended ? (settled ? "SETTLED" : "CLOSED")
                : starts.isBefore(now.plusHours(24)) ? "LOCKED" : "PREPARING";
        Map<String, Object> liveLot = lots.stream().filter(l -> "ACTIVE".equals(l.get("status"))).findFirst().map(l -> map(
                "auction_id", PublicId.format(PublicId.AUCTION, ((Number) l.get("auction_id")).longValue()),
                "lot_no", lots.indexOf(l) + 1,
                "title", l.get("product_name"),
                "image_url", l.get("image_url") == null ? "" : l.get("image_url"),
                "current_price", l.get("current_price"),
                "ends_at", l.get("end_time"))).orElse(null);
        long bidders = jdbc.queryForObject("""
                select count(distinct d.user_id) from auction.auction_deposit d join auction.auction a on a.auction_id = d.auction_id
                where a.session_id = ? and d.status in ('LOCKED', 'HELD')""", Long.class, sessionId);
        Object raw = row.get("categories");
        String categoryLabel;
        try {
            categoryLabel = raw instanceof Array arr ? String.join(", ", (String[]) arr.getArray()) : "";
        } catch (java.sql.SQLException ex) {
            categoryLabel = "";
        }
        BigDecimal totalOpening = lots.stream().map(l -> (BigDecimal) l.get("start_price")).reduce(BigDecimal.ZERO, BigDecimal::add);
        long sold = lots.stream().filter(l -> l.get("winner_id") != null).count();
        BigDecimal hammerTotal = lots.stream().map(l -> (BigDecimal) l.get("hammer_price")).filter(java.util.Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("session_id", Ops.id(Ops.SESSION, sessionId));
        item.put("name", row.get("name"));
        item.put("host_name", row.get("host_name"));
        item.put("kind", "REGULAR");
        item.put("category_label", categoryLabel);
        item.put("lot_count", lots.size());
        item.put("lots_sold", ended ? sold : null);
        item.put("starts_at", starts);
        item.put("ends_at", row.get("ends_at"));
        item.put("status", status);
        item.put("total_opening", totalOpening);
        item.put("hammer_total", ended ? hammerTotal : null);
        item.put("ops_note", lots.size() + " lô · " + bidders + " người đã đặt cọc");
        item.put("live_lot", liveLot);
        item.put("registered_bidders", bidders);
        return item;
    }

    private static String tabOf(String status) {
        return switch (status) {
            case "LIVE" -> "LIVE";
            case "LOCKED", "PREPARING" -> "UPCOMING";
            default -> "ENDED";
        };
    }

    // ------------------------------------------------------------------ helpers

    private Map<String, Object> toDraft(Map<String, Object> row) {
        Map<String, Object> settingsMap = json.readValue(row.get("settings").toString(), Map.class);
        List<String> categories = new ArrayList<>();
        List<String> lots = new ArrayList<>();
        try {
            if (row.get("categories") instanceof Array arr) {
                categories.addAll(List.of((String[]) arr.getArray()));
            }
            if (row.get("lot_ids") instanceof Array arr) {
                for (Long id : (Long[]) arr.getArray()) {
                    lots.add(Ops.id(Ops.CONSIGNMENT, id));
                }
            }
        } catch (java.sql.SQLException ex) {
            throw new IllegalStateException(ex);
        }
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("name", row.get("name"));
        d.put("categories", categories);
        d.put("foreword", row.get("foreword") == null ? "" : row.get("foreword"));
        d.put("starts_at", row.get("starts_at"));
        d.put("ends_at", row.get("ends_at"));
        d.putAll(settingsMap);
        // Nháp cũ có thể còn cấu hình trước v0.8 (Buyer's Premium, bậc bước giá, phiên kín) — không còn hiệu lực
        d.keySet().removeAll(List.of("buyer_premium_rate", "increment_tiers", "private_salon"));
        d.put("deposit_rate", DEPOSIT_RATE);
        d.put("lot_ids", lots);
        return d;
    }

    private Object textArray(List<String> values) {
        return jdbc.execute((java.sql.Connection c) -> c.createArrayOf("text", values.toArray()));
    }

    private Object longArray(List<Long> values) {
        return jdbc.execute((java.sql.Connection c) -> c.createArrayOf("bigint", values.toArray()));
    }

    /** Body của PUT /sessions/draft và POST /sessions (SessionDraft của frontend) */
    record Draft(String name, List<String> categories, String foreword, OffsetDateTime startsAt, OffsetDateTime endsAt,
                 Map<String, Object> settings, List<Long> lotIds) {

        @SuppressWarnings("unchecked")
        static Draft parse(Map<String, Object> body, boolean publish) {
            if (body == null) {
                throw Ops.badRequest("Body is required");
            }
            String name = body.get("name") == null ? "" : body.get("name").toString().trim();
            if (publish && name.isEmpty()) {
                throw Ops.badRequest("name is required");
            }
            if (name.isEmpty()) {
                name = "Phiên chưa đặt tên";
            }
            OffsetDateTime startsAt = time(body.get("starts_at"), "starts_at");
            OffsetDateTime endsAt = time(body.get("ends_at"), "ends_at");
            if (!endsAt.isAfter(startsAt)) {
                throw Ops.badRequest("ends_at must be after starts_at");
            }
            List<String> categories = body.get("categories") instanceof List<?> l ? l.stream().map(Object::toString).toList() : List.of();
            List<Long> lots = new ArrayList<>();
            if (body.get("lot_ids") instanceof List<?> l) {
                for (Object o : l) {
                    long id = Ops.parse(Ops.CONSIGNMENT, o.toString());
                    if (!lots.contains(id)) {
                        lots.add(id);
                    }
                }
            }
            if (publish && lots.isEmpty()) {
                throw Ops.badRequest("lot_ids must not be empty");
            }
            Map<String, Object> settings = new LinkedHashMap<>();
            settings.put("anti_snipe", body.get("anti_snipe") instanceof Map<?, ?> m ? m : map("enabled", true));
            // v0.8 mục 6.2/6.3: cọc cố định 10% Starting, bước giá lấy từ báo giá của từng lô; không có Buyer's Premium hay phiên kín
            settings.put("deposit_rate", DEPOSIT_RATE);
            return new Draft(name, categories, body.get("foreword") == null ? null : body.get("foreword").toString(),
                    startsAt, endsAt, settings, lots);
        }

        private static OffsetDateTime time(Object value, String field) {
            if (value == null) {
                throw Ops.badRequest(field + " is required");
            }
            try {
                return OffsetDateTime.parse(value.toString());
            } catch (java.time.format.DateTimeParseException ex) {
                throw Ops.badRequest("Invalid " + field);
            }
        }
    }
}
