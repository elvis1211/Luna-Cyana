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

    /** Trạng thái lô đã kết thúc (dùng chung cho tab danh sách và KPI): bán được, không đạt giá sàn, huỷ, không hoàn tất */
    static final List<String> TERMINAL_LOT_STATUSES = List.of("ENDED", "UNSOLD", "CANCELLED", "NOT_COMPLETED");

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
        return setup(staffId, null, null);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> setup(long staffId, String sessionId) {
        return setup(staffId, sessionId, null);
    }

    /**
     * sessionId: sửa phiên đã lên lịch, nạp đúng thông tin phiên đó kèm các lô đang có trong phiên; editing.editable = false
     * khi phiên đã khóa (24 giờ trước giờ mở). draftId: mở lại một bản nháp của chính Staff. Không có cả hai: phiên mới trống
     * (Staff giữ được nhiều bản nháp, soạn phiên mới không đè bản nháp đang có).
     */
    @Transactional(readOnly = true)
    public Map<String, Object> setup(long staffId, String sessionId, String draftId) {
        Map<String, Object> row;
        Map<String, Object> editing = null;
        List<Long> include = List.of();
        if (sessionId != null && !sessionId.isBlank()) {
            long id = Ops.parse(Ops.SESSION, sessionId);
            List<Map<String, Object>> found = jdbc.queryForList("""
                    select s.*, coalesce(pr.full_name, u.user_name) as host_name from ops.auction_session s
                    join identity.users u on u.user_id = s.created_by left join identity.profile pr on pr.user_id = s.created_by
                    where s.session_id = ? and s.status = 'SCHEDULED'""", id);
            if (found.isEmpty()) {
                throw Ops.notFound();
            }
            row = found.get(0);
            Map<String, Object> item = sessionItem(row, Ops.now());
            include = sessionLotIds(row);
            editing = map("session_id", Ops.id(Ops.SESSION, id), "status", item.get("status"),
                    "editable", "PREPARING".equals(item.get("status")), "registered_bidders", item.get("registered_bidders"));
        } else if (draftId != null && !draftId.isBlank()) {
            List<Map<String, Object>> drafts = jdbc.queryForList(
                    "select * from ops.auction_session where session_id = ? and created_by = ? and status = 'DRAFT'", Ops.parse(Ops.SESSION, draftId), staffId);
            if (drafts.isEmpty()) {
                throw Ops.notFound();
            }
            row = drafts.get(0);
        } else {
            row = null;
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("draft", row == null ? null : toDraft(row));
        out.put("draft_id", row == null ? null : Ops.id(Ops.SESSION, ((Number) row.get("session_id")).longValue()));
        out.put("saved_at", row == null ? null : row.get("updated_at"));
        out.put("editing", editing);
        out.put("defaults", defaults());
        out.put("categories", jdbc.queryForList("select category_name from catalog.category where status = 'ACTIVE' order by category_name", String.class));
        // AUC-01: lô đang có task do đồng nghiệp giữ (còn lease) -> ghi tên để giao diện khoá, không cho chọn
        Map<String, String> heldBy = new LinkedHashMap<>();
        jdbc.query("""
                select t.ref_id, coalesce(p.full_name, u.user_name) as name from ops.staff_task t
                join identity.users u on u.user_id = t.assignee_id left join identity.profile p on p.user_id = t.assignee_id
                where t.ref_type = 'CONSIGNMENT' and t.status = 'IN_PROGRESS' and t.assignee_id <> ?
                  and (t.lease_expires_at is null or t.lease_expires_at > now())""",
                (org.springframework.jdbc.core.RowCallbackHandler) rs -> heldBy.putIfAbsent(Ops.id(Ops.CONSIGNMENT, rs.getLong("ref_id")), rs.getString("name")),
                staffId);
        out.put("eligible_lots", eligibleLots(include).values().stream().map(l -> {
            Map<String, Object> copy = new LinkedHashMap<>(l);
            copy.keySet().removeIf(k -> k.startsWith("_"));
            copy.put("held_by", heldBy.get((String) l.get("consignment_id")));
            return copy;
        }).toList());
        out.put("deposit_rate_options", List.of(DEPOSIT_RATE));
        out.put("lot_target", settings.lotTarget);
        return out;
    }

    private List<Long> sessionLotIds(Map<String, Object> row) {
        try {
            return row.get("lot_ids") instanceof Array arr ? List.of((Long[]) arr.getArray()) : List.of();
        } catch (java.sql.SQLException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private Map<String, Object> defaults() {
        OffsetDateTime start = OffsetDateTime.now(Ops.VN).plusDays(3).withHour(19).withMinute(0).withSecond(0).withNano(0);
        return map(
                "name", "",
                "categories", List.of(),
                "foreword", "",
                "starts_at", start,
                "ends_at", start.plusDays(3),
                "anti_snipe", antiSnipeRule(true),
                "deposit_rate", DEPOSIT_RATE,
                "lot_ids", List.of());
    }

    /** Hồ sơ đã trả phí (Online) / đã nhập kho (Premium) / yêu cầu đấu giá lại, chưa gắn phiên, có đề xuất đã đồng ý */
    private Map<Long, Map<String, Object>> eligibleLots() {
        return eligibleLots(List.of());
    }

    /** include: thêm các hồ sơ đang nằm trong phiên đang sửa (đã SCHEDULED nên không còn trong danh sách đủ điều kiện) */
    private Map<Long, Map<String, Object>> eligibleLots(List<Long> include) {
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
                   or c.consignment_id = any(?)
                order by c.updated_at, c.consignment_id""", (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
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
        }, longArray(include));
        return lots;
    }

    // ------------------------------------------------------------------ nháp & xuất bản

    @Transactional
    public Map<String, Object> saveDraft(long staffId, Map<String, Object> body) {
        Draft d = Draft.parse(body, false);
        String settingsJson = json.writeValueAsString(d.settings());
        List<Long> existing = ownDraft(staffId, body);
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
        List<Long> draft = ownDraft(staffId, body);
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
        boolean antiSnipe = antiSnipe(d);
        for (Long id : d.lotIds()) {
            scheduleLot(staffId, sessionId, id, eligible.get(id), d, antiSnipe);
        }
        return map("draft_id", Ops.id(Ops.SESSION, sessionId), "saved_at", Ops.now(), "status", "SCHEDULED",
                "session_id", Ops.id(Ops.SESSION, sessionId));
    }

    /** Staff bật/tắt chống bắn tỉa cho từng phiên; số phút là quy tắc cố định (v0.8 mục 6.2, BR-BID-02) */
    /** Bản nháp đang mở (body.draft_id) của chính Staff, khoá dòng; không gửi draft_id thì rỗng (tạo mới) */
    private List<Long> ownDraft(long staffId, Map<String, Object> body) {
        Object raw = body == null ? null : body.get("draft_id");
        if (raw == null || raw.toString().isBlank()) {
            return List.of();
        }
        List<Long> found = jdbc.queryForList("""
                select session_id from ops.auction_session where session_id = ? and created_by = ? and status = 'DRAFT' for update""",
                Long.class, Ops.parse(Ops.SESSION, raw.toString()), staffId);
        if (found.isEmpty()) {
            throw Ops.notFound();
        }
        return found;
    }

    /** Xoá một bản nháp của chính Staff (chưa công khai nên không ảnh hưởng lô hay người mua) */
    @Transactional
    public void deleteDraft(long staffId, String draftId) {
        if (jdbc.update("delete from ops.auction_session where session_id = ? and created_by = ? and status = 'DRAFT'",
                Ops.parse(Ops.SESSION, draftId), staffId) == 0) {
            throw Ops.notFound();
        }
    }

    private static boolean antiSnipe(Draft d) {
        return !Boolean.FALSE.equals(((Map<?, ?>) d.settings().get("anti_snipe")).get("enabled"));
    }

    /** Quy tắc chống bắn tỉa đang áp dụng (cấu hình app.auction.anti-sniping.*), max_extensions 0 = không giới hạn */
    private Map<String, Object> antiSnipeRule(boolean enabled) {
        return map("enabled", enabled, "window_seconds", snipeWindow.toSeconds(), "extend_minutes", snipeExtension.toMinutes(), "max_extensions", 0);
    }

    /** Tạo phiên SCHEDULED cho một lô, gắn hồ sơ ký gửi (nhớ trạng thái trước đó để gỡ ra được), đóng task, audit */
    private void scheduleLot(long staffId, long sessionId, long id, Map<String, Object> lot, Draft d, boolean antiSnipe) {
        // AUC-01: hồ sơ đang có task do đồng nghiệp giữ (còn lease) thì chỉ người đó được lên lịch; đồng nghiệp chỉ đọc
        List<String> heldByOthers = jdbc.queryForList("""
                select coalesce(p.full_name, u.user_name) from ops.staff_task t
                join identity.users u on u.user_id = t.assignee_id left join identity.profile p on p.user_id = t.assignee_id
                where t.ref_type = 'CONSIGNMENT' and t.ref_id = ? and t.status = 'IN_PROGRESS'
                  and t.assignee_id <> ? and (t.lease_expires_at is null or t.lease_expires_at > now())""", String.class, id, staffId);
        if (!heldByOthers.isEmpty()) {
            throw Ops.conflict("Lô " + Ops.id(Ops.CONSIGNMENT, id) + " đang do " + heldByOthers.get(0)
                    + " xử lý; chỉ người đang giữ task mới lên lịch được lô này");
        }
        BigDecimal start = (BigDecimal) lot.get("opening_bid");
        BigDecimal percent = (BigDecimal) lot.get("bid_increment_percent");
        BigDecimal increment = (BigDecimal) lot.get("bid_increment");
        long auctionId = jdbc.queryForObject("""
                insert into auction.auction (product_id, start_time, end_time, bid_increment, start_price, bid_increment_percent,
                    reserve_price, spot_price, status, extended_bidding, submitted_at, reviewed_by, reviewed_at, session_id, service_type)
                values (?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, now(), ?, now(), ?,
                        (select service_type from ops.consignment where consignment_id = ?)) returning auction_id""", Long.class,
                lot.get("_product_id"), d.startsAt(), d.endsAt(), increment, start, percent, lot.get("reserve_price"),
                lot.get("_buy_now"), antiSnipe, staffId, sessionId, id);
        jdbc.update("""
                update ops.consignment set scheduled_from_status = status, scheduled_from_relist = relist_request,
                       status = 'SCHEDULED', auction_id = ?, relist_request = null, updated_at = now() where consignment_id = ?""",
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

    /**
     * PUT /staff/auction/sessions/{id}: sửa phiên đã lên lịch khi còn ở PREPARING (hơn 24 giờ trước giờ mở, chưa lô nào mở).
     * Đổi tên, danh mục, lời giới thiệu, chống bắn tỉa luôn được; đổi giờ hoặc gỡ lô thì không được khi đã có người đặt cọc
     * (thay đổi nhạy cảm với Buyer đã tham gia, business-rules 4.3). Thêm lô mới thì lô phải đủ điều kiện như lúc xuất bản.
     */
    @Transactional
    public Map<String, Object> update(long staffId, String sessionIdText, Map<String, Object> body) {
        long sessionId = Ops.parse(Ops.SESSION, sessionIdText);
        List<Map<String, Object>> found = jdbc.queryForList("""
                select s.*, coalesce(pr.full_name, u.user_name) as host_name from ops.auction_session s
                join identity.users u on u.user_id = s.created_by left join identity.profile pr on pr.user_id = s.created_by
                where s.session_id = ? and s.status = 'SCHEDULED' for update of s""", sessionId);
        if (found.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> row = found.get(0);
        Map<String, Object> item = sessionItem(row, Ops.now());
        if (!"PREPARING".equals(item.get("status"))) {
            throw Ops.conflict("This session is locked (it opens within 24 hours or has already started) and can no longer be edited");
        }
        Draft d = Draft.parse(body, true);
        if (!d.startsAt().isAfter(Ops.now())) {
            throw Ops.badRequest("starts_at must be in the future");
        }
        List<Long> current = sessionLotIds(row);
        List<Long> removed = current.stream().filter(id -> !d.lotIds().contains(id)).toList();
        List<Long> added = d.lotIds().stream().filter(id -> !current.contains(id)).toList();
        boolean timeChanged = !d.startsAt().isEqual((OffsetDateTime) row.get("starts_at")) || !d.endsAt().isEqual((OffsetDateTime) row.get("ends_at"));
        long bidders = ((Number) item.get("registered_bidders")).longValue();
        if (bidders > 0 && timeChanged) {
            throw Ops.conflict("Bidders have already placed deposits, so the session time can no longer be changed");
        }

        // Lô gỡ ra: xoá phiên chưa mở của lô đó (không có cọc/giao dịch) và trả hồ sơ về trạng thái trước khi xếp phiên
        for (Long id : removed) {
            Long auctionId = jdbc.query("select auction_id from ops.consignment where consignment_id = ? for update",
                    rs -> rs.next() ? rs.getObject(1, Long.class) : null, id);
            if (auctionId != null) {
                long used = jdbc.queryForObject("""
                        select (select count(*) from auction.auction_deposit where auction_id = ?)
                             + (select count(*) from commerce.wallet_transaction where auction_id = ?)""", Long.class, auctionId, auctionId);
                if (used > 0) {
                    throw Ops.conflict("Lot " + Ops.id(Ops.CONSIGNMENT, id) + " already has deposits and cannot be removed from the session");
                }
            }
            jdbc.update("""
                    update ops.consignment set status = coalesce(scheduled_from_status, case service_type when 'ONLINE' then 'FEE_PAID' else 'VERIFIED' end),
                           relist_request = scheduled_from_relist, scheduled_from_status = null, scheduled_from_relist = null,
                           auction_id = null, updated_at = now() where consignment_id = ?""", id);
            if (auctionId != null) {
                jdbc.update("delete from auction.auction where auction_id = ? and status = 'SCHEDULED'", auctionId);
                audit.record(staffId, AuditAction.AUCTION_CANCELLED, "AUCTION", PublicId.format(PublicId.AUCTION, auctionId),
                        "Removed from session before it opened", null, null, map("session_id", Ops.id(Ops.SESSION, sessionId), "consignment_id", Ops.id(Ops.CONSIGNMENT, id)));
            }
        }

        // Lô thêm vào: phải đủ điều kiện như lúc xuất bản
        Map<Long, Map<String, Object>> eligible = Map.of();
        if (!added.isEmpty()) {
            for (Long id : added.stream().sorted().toList()) {
                jdbc.queryForList("select consignment_id from ops.consignment where consignment_id = ? for update", Long.class, id);
            }
            eligible = eligibleLots();
            for (Long id : added) {
                if (!eligible.containsKey(id)) {
                    throw Ops.conflict("Lot " + Ops.id(Ops.CONSIGNMENT, id) + " is not eligible for scheduling");
                }
            }
        }

        boolean antiSnipe = antiSnipe(d);
        jdbc.update("""
                update ops.auction_session set name = ?, categories = ?, foreword = ?, starts_at = ?, ends_at = ?, settings = ?::jsonb,
                       lot_ids = ?, updated_at = now() where session_id = ?""",
                d.name(), textArray(d.categories()), d.foreword(), d.startsAt(), d.endsAt(), json.writeValueAsString(d.settings()),
                longArray(d.lotIds()), sessionId);
        // Lô giữ nguyên: theo giờ và chống bắn tỉa mới của phiên
        jdbc.update("""
                update auction.auction set start_time = ?, end_time = ?, extended_bidding = ?
                where session_id = ? and status = 'SCHEDULED'""", d.startsAt(), d.endsAt(), antiSnipe, sessionId);
        for (Long id : added) {
            scheduleLot(staffId, sessionId, id, eligible.get(id), d, antiSnipe);
        }
        return map("draft_id", Ops.id(Ops.SESSION, sessionId), "saved_at", Ops.now(), "status", "SCHEDULED",
                "session_id", Ops.id(Ops.SESSION, sessionId));
    }

    // ------------------------------------------------------------------ danh sách phiên

    @Transactional(readOnly = true)
    public Map<String, Object> list(String tab, String q, String status, String kind, String sort, Integer page, Integer size) {
        return list(null, tab, q, status, kind, sort, page, size);
    }

    /** viewerId: Staff đang xem; bản nháp (chưa công khai) chỉ hiện với người soạn, ở tab DRAFT */
    @Transactional(readOnly = true)
    public Map<String, Object> list(Long viewerId, String tab, String q, String status, String kind, String sort, Integer page, Integer size) {
        String t = Ops.oneOf(tab == null ? "ALL" : tab, "tab", List.of("ALL", "LIVE", "UPCOMING", "ENDED", "DRAFT"));
        String st = Ops.oneOf(status, "status", List.of("LIVE", "LOCKED", "PREPARING", "CLOSED", "SETTLED", "DRAFT"));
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
        if (viewerId != null) {
            for (Map<String, Object> row : jdbc.queryForList("""
                    select s.*, coalesce(pr.full_name, u.user_name) as host_name from ops.auction_session s
                    join identity.users u on u.user_id = s.created_by left join identity.profile pr on pr.user_id = s.created_by
                    where s.status = 'DRAFT' and s.created_by = ?""", viewerId)) {
                sessions.add(draftItem(row));
            }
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
        counts.put("DRAFT", filtered.stream().filter(m -> tabOf((String) m.get("status")).equals("DRAFT")).count());
        List<Map<String, Object>> rows = new ArrayList<>(filtered.stream().filter(m -> "ALL".equals(t) || t.equals(tabOf((String) m.get("status")))).toList());
        rows.sort("VALUE_DESC".equals(s)
                ? Comparator.comparing((Map<String, Object> m) -> (BigDecimal) m.get("total_opening")).reversed()
                : Comparator.comparing((Map<String, Object> m) -> (OffsetDateTime) m.get("starts_at")).reversed());
        OffsetDateTime today = Ops.startOfTodayVn();
        OffsetDateTime monthStart = today.withDayOfMonth(1);
        // UI-01: mẫu số gồm mọi lô đã chốt (bán được ENDED + không đạt giá sàn UNSOLD), không chỉ lô có người thắng
        long endedLots = jdbc.queryForObject("select count(*) from auction.auction where session_id is not null and status in ('ENDED', 'UNSOLD') and closed_at >= ?", Long.class, monthStart);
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
        // UI-01: lô không đạt giá sàn (UNSOLD) cũng là lô đã kết thúc
        boolean ended = !lots.isEmpty() && lots.stream().allMatch(l -> TERMINAL_LOT_STATUSES.contains(l.get("status")));
        boolean settled = ended && lots.stream().allMatch(l -> l.get("winner_id") == null || "COMPLETED".equals(l.get("settlement_status"))
                // VOIDED (V66): kết quả lô đã huỷ, cọc đã hoàn, không còn việc phải làm
                || "VOIDED".equals(l.get("settlement_status")));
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

    /** Bản nháp chưa công khai: chưa có phiên đấu giá nào, số lô lấy từ lot_ids */
    private Map<String, Object> draftItem(Map<String, Object> row) {
        List<Long> lots = sessionLotIds(row);
        Object raw = row.get("categories");
        String categoryLabel;
        try {
            categoryLabel = raw instanceof Array arr ? String.join(", ", (String[]) arr.getArray()) : "";
        } catch (java.sql.SQLException ex) {
            categoryLabel = "";
        }
        BigDecimal totalOpening = lots.isEmpty() ? BigDecimal.ZERO : jdbc.queryForObject("""
                select coalesce(sum(pp.starting_price), 0) from ops.consignment c
                join lateral (select starting_price from ops.consignment_proposal x where x.consignment_id = c.consignment_id
                              and x.status = 'ACCEPTED' order by x.version desc limit 1) pp on true
                where c.consignment_id = any(?)""", BigDecimal.class, longArray(lots));
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("session_id", Ops.id(Ops.SESSION, ((Number) row.get("session_id")).longValue()));
        item.put("name", row.get("name"));
        item.put("host_name", row.get("host_name"));
        item.put("kind", "REGULAR");
        item.put("category_label", categoryLabel);
        item.put("lot_count", lots.size());
        item.put("lots_sold", null);
        item.put("starts_at", row.get("starts_at"));
        item.put("ends_at", row.get("ends_at"));
        item.put("status", "DRAFT");
        item.put("total_opening", totalOpening);
        item.put("hammer_total", null);
        item.put("ops_note", lots.size() + " lô · bản nháp, chưa công khai");
        item.put("live_lot", null);
        item.put("registered_bidders", 0L);
        item.put("saved_at", row.get("updated_at"));
        return item;
    }

    private static String tabOf(String status) {
        return switch (status) {
            case "LIVE" -> "LIVE";
            case "LOCKED", "PREPARING" -> "UPCOMING";
            case "DRAFT" -> "DRAFT";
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
        // BR-BID-02 is mandatory, including legacy drafts saved with enabled=false.
        d.put("anti_snipe", antiSnipeRule(true));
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
            // BR-BID-02 cannot be disabled; reject rather than silently ignoring a false setting.
            if (body.get("anti_snipe") instanceof Map<?, ?> m && !Boolean.TRUE.equals(m.get("enabled"))) {
                throw Ops.badRequest("Anti-sniping is mandatory (BR-BID-02); enabled must be true");
            }
            settings.put("anti_snipe", map("enabled", true));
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
