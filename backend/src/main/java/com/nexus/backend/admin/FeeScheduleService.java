package com.nexus.backend.admin;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.common.OpsSettings;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Biểu phí ký gửi cố định theo bậc Giá trị thị trường thẩm định (v0.8 mục 5.2, 7.5; BR-FEE-01, BR-FEE-03).
 * <ul>
 *   <li>Admin soạn một bản nháp (thêm / sửa / xoá bậc) rồi áp dụng. Bản đang áp dụng chuyển ARCHIVED, bản nháp thành ACTIVE.</li>
 *   <li>Mỗi bậc: [min_value, max_value) với max_value null = trở lên; các bậc phải liền nhau từ 0, không chồng, không hở.</li>
 *   <li>Báo giá lưu tier, phí và phiên bản biểu phí lúc gửi (mục 5.3), nên áp dụng bản mới không đổi hồ sơ cũ.</li>
 *   <li>Chưa áp dụng bản nào thì dùng mức trong cấu hình (app.ops.consignment.*).</li>
 * </ul>
 */
@Service
public class FeeScheduleService {

    public static final String TIER_PREFIX = "FTR";

    private final JdbcTemplate jdbc;
    private final OpsSettings settings;
    private final AuditService audit;

    public FeeScheduleService(OpsJdbc opsJdbc, OpsSettings settings, AuditService audit) {
        this.jdbc = opsJdbc.template();
        this.settings = settings;
        this.audit = audit;
    }

    /** Kết quả tra phí cho một báo giá; version null = mức cấu hình */
    public record Quote(String tier, BigDecimal fee, Integer version) {
    }

    public record TierInput(String name, BigDecimal minValue, BigDecimal maxValue, BigDecimal onlineFee, BigDecimal premiumFee, String note) {
    }

    private record Tier(long id, String name, BigDecimal min, BigDecimal max, BigDecimal online, BigDecimal premium, String note) {
    }

    // ================================================================== tra phí

    @Transactional(readOnly = true)
    public Quote quote(String serviceType, BigDecimal marketValue) {
        Map<String, Object> active = schedule("ACTIVE");
        if (active == null) {
            String tier = settings.tierOf(marketValue);
            return new Quote(tier, settings.serviceFee(serviceType, tier), null);
        }
        List<Tier> tiers = tiers(((Number) active.get("schedule_id")).longValue());
        for (int i = 0; i < tiers.size(); i++) {
            Tier t = tiers.get(i);
            if (marketValue.compareTo(t.min()) >= 0 && (t.max() == null || marketValue.compareTo(t.max()) < 0)) {
                return new Quote("TIER_" + (i + 1), "PREMIUM".equals(serviceType) ? t.premium() : t.online(),
                        ((Number) active.get("version")).intValue());
            }
        }
        throw new IllegalStateException("Active fee schedule does not cover " + marketValue);
    }

    /**
     * Các bậc phí đang dùng cho một loại dịch vụ (bản đang áp dụng, chưa có thì mức cấu hình), để AUCTION thấy trước bậc và phí
     * sẽ báo cho Seller khi nhập dải giá. Bậc tính theo [min_value, max_value) của giá trị thị trường (điểm giữa dải giá).
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> tiersFor(String serviceType) {
        Map<String, Object> active = schedule("ACTIVE");
        List<Tier> tiers = active == null ? defaultTiers() : tiers(((Number) active.get("schedule_id")).longValue());
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < tiers.size(); i++) {
            Tier t = tiers.get(i);
            out.add(map("code", "TIER_" + (i + 1), "name", t.name(), "min_value", t.min(), "max_value", t.max(),
                    "fee", "PREMIUM".equals(serviceType) ? t.premium() : t.online()));
        }
        return out;
    }

    // ================================================================== xem

    @Transactional(readOnly = true)
    public Map<String, Object> overview() {
        Map<String, Object> draft = schedule("DRAFT");
        Map<String, Object> active = schedule("ACTIVE");
        List<Map<String, Object>> history = new ArrayList<>();
        for (Map<String, Object> s : jdbc.queryForList(SELECT + " where s.status = 'ARCHIVED' order by s.version desc limit 20")) {
            history.add(view(s));
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("draft", draft == null ? null : view(draft));
        m.put("active", active == null ? null : view(active));
        m.put("history", history);
        // Mức đang dùng khi chưa áp dụng bản nào (đọc từ cấu hình)
        m.put("config_default", active == null ? map("tiers", defaultTiers().stream().map(t -> tierView(t, null)).toList()) : null);
        return m;
    }

    // ================================================================== bản nháp

    @Transactional
    public Map<String, Object> addTier(long adminId, TierInput input) {
        long draft = ensureDraft(adminId);
        validateTier(input);
        jdbc.update("""
                insert into ops.fee_schedule_tier (schedule_id, name, min_value, max_value, online_fee, premium_fee, note)
                values (?, ?, ?, ?, ?, ?, ?)""", draft, input.name().trim(), input.minValue(), input.maxValue(), input.onlineFee(),
                input.premiumFee(), Ops.blankToNull(input.note()));
        touch(draft);
        return overview();
    }

    @Transactional
    public Map<String, Object> updateTier(long adminId, String tierId, TierInput input) {
        long draft = ensureDraft(adminId);
        validateTier(input);
        int n = jdbc.update("""
                update ops.fee_schedule_tier set name = ?, min_value = ?, max_value = ?, online_fee = ?, premium_fee = ?, note = ?
                where tier_id = ? and schedule_id = ?""", input.name().trim(), input.minValue(), input.maxValue(), input.onlineFee(),
                input.premiumFee(), Ops.blankToNull(input.note()), Ops.parse(TIER_PREFIX, tierId), draft);
        if (n == 0) {
            throw Ops.notFound();
        }
        touch(draft);
        return overview();
    }

    @Transactional
    public Map<String, Object> deleteTier(long adminId, String tierId) {
        long draft = ensureDraft(adminId);
        if (jdbc.update("delete from ops.fee_schedule_tier where tier_id = ? and schedule_id = ?", Ops.parse(TIER_PREFIX, tierId), draft) == 0) {
            throw Ops.notFound();
        }
        touch(draft);
        return overview();
    }

    /** Bỏ bản nháp */
    @Transactional
    public Map<String, Object> discardDraft() {
        Map<String, Object> draft = schedule("DRAFT");
        if (draft == null) {
            throw Ops.notFound();
        }
        jdbc.update("delete from ops.fee_schedule where schedule_id = ?", draft.get("schedule_id"));
        return overview();
    }

    /** Áp dụng bản nháp: kiểm tra các bậc liền nhau từ 0, bản cũ ARCHIVED, audit FEE_SCHEDULE_PUBLISHED. Bắt buộc ghi chú. */
    @Transactional
    public Map<String, Object> publish(long adminId, String note) {
        String why = Ops.required(note, "note");
        Map<String, Object> draft = schedule("DRAFT");
        if (draft == null) {
            throw Ops.conflict("There is no draft to publish");
        }
        long draftId = ((Number) draft.get("schedule_id")).longValue();
        List<Tier> tiers = tiers(draftId);
        validateCoverage(tiers);
        Map<String, Object> active = schedule("ACTIVE");
        if (active != null) {
            jdbc.update("update ops.fee_schedule set status = 'ARCHIVED', archived_at = now() where schedule_id = ?", active.get("schedule_id"));
        }
        jdbc.update("""
                update ops.fee_schedule set status = 'ACTIVE', note = ?, published_by = ?, published_at = now(), updated_at = now()
                where schedule_id = ?""", why, adminId, draftId);
        audit.record(adminId, "FEE_SCHEDULE_PUBLISHED", "FEE_SCHEDULE", "v" + draft.get("version"), why, null,
                active == null ? map("version", null) : map("version", active.get("version")),
                map("version", draft.get("version"), "tiers", tiers.size()));
        return overview();
    }

    // ================================================================== helpers

    private static final String SELECT = """
            select s.*, coalesce(pc.full_name, uc.user_name) as created_by_name, coalesce(pp.full_name, up.user_name) as published_by_name
            from ops.fee_schedule s
            join identity.users uc on uc.user_id = s.created_by left join identity.profile pc on pc.user_id = s.created_by
            left join identity.users up on up.user_id = s.published_by left join identity.profile pp on pp.user_id = s.published_by""";

    private Map<String, Object> schedule(String status) {
        List<Map<String, Object>> rows = jdbc.queryForList(SELECT + " where s.status = ?", status);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private Map<String, Object> view(Map<String, Object> s) {
        List<Tier> tiers = tiers(((Number) s.get("schedule_id")).longValue());
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < tiers.size(); i++) {
            out.add(tierView(tiers.get(i), "TIER_" + (i + 1)));
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("version", "v" + s.get("version"));
        m.put("status", s.get("status"));
        m.put("tiers", out);
        m.put("created_by", s.get("created_by_name"));
        m.put("updated_at", s.get("updated_at"));
        m.put("note", s.get("note"));
        m.put("published_by", s.get("published_by_name"));
        m.put("published_at", s.get("published_at"));
        m.put("archived_at", s.get("archived_at"));
        return m;
    }

    private static Map<String, Object> tierView(Tier t, String code) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("tier_id", t.id() == 0 ? null : Ops.id(TIER_PREFIX, t.id()));
        m.put("code", code);
        m.put("name", t.name());
        m.put("min_value", t.min());
        m.put("max_value", t.max());
        m.put("online_fee", t.online());
        m.put("premium_fee", t.premium());
        m.put("note", t.note());
        return m;
    }

    private List<Tier> tiers(long scheduleId) {
        return jdbc.query("select * from ops.fee_schedule_tier where schedule_id = ? order by min_value, tier_id",
                (rs, i) -> new Tier(rs.getLong("tier_id"), rs.getString("name"), rs.getBigDecimal("min_value"), rs.getBigDecimal("max_value"),
                        rs.getBigDecimal("online_fee"), rs.getBigDecimal("premium_fee"), rs.getString("note")), scheduleId);
    }

    /** 3 bậc trong cấu hình (dùng khi chưa áp dụng bản nào và làm điểm xuất phát của bản nháp đầu tiên) */
    private List<Tier> defaultTiers() {
        return List.of(
                new Tier(0, "Dưới " + plain(settings.tier2From), BigDecimal.ZERO, settings.tier2From,
                        settings.serviceFee("ONLINE", "TIER_1"), settings.serviceFee("PREMIUM", "TIER_1"), null),
                new Tier(0, "Từ " + plain(settings.tier2From) + " đến dưới " + plain(settings.tier3From), settings.tier2From, settings.tier3From,
                        settings.serviceFee("ONLINE", "TIER_2"), settings.serviceFee("PREMIUM", "TIER_2"), null),
                new Tier(0, "Từ " + plain(settings.tier3From), settings.tier3From, null,
                        settings.serviceFee("ONLINE", "TIER_3"), settings.serviceFee("PREMIUM", "TIER_3"), null));
    }

    private static String plain(BigDecimal v) {
        return String.format("%,d", v.longValue()).replace(',', '.') + "đ";
    }

    /** Có bản nháp thì dùng; chưa có thì tạo từ bản đang áp dụng (hoặc mức cấu hình) */
    private long ensureDraft(long adminId) {
        Map<String, Object> draft = schedule("DRAFT");
        if (draft != null) {
            return ((Number) draft.get("schedule_id")).longValue();
        }
        int version = jdbc.queryForObject("select coalesce(max(version), 0) + 1 from ops.fee_schedule", Integer.class);
        long id = jdbc.queryForObject("insert into ops.fee_schedule (version, status, created_by) values (?, 'DRAFT', ?) returning schedule_id",
                Long.class, version, adminId);
        Map<String, Object> active = schedule("ACTIVE");
        List<Tier> source = active == null ? defaultTiers() : tiers(((Number) active.get("schedule_id")).longValue());
        for (Tier t : source) {
            jdbc.update("""
                    insert into ops.fee_schedule_tier (schedule_id, name, min_value, max_value, online_fee, premium_fee, note)
                    values (?, ?, ?, ?, ?, ?, ?)""", id, t.name(), t.min(), t.max(), t.online(), t.premium(), t.note());
        }
        return id;
    }

    private void touch(long scheduleId) {
        jdbc.update("update ops.fee_schedule set updated_at = now() where schedule_id = ?", scheduleId);
    }

    private static void validateTier(TierInput t) {
        if (t == null || Ops.blankToNull(t.name()) == null) {
            throw Ops.badRequest("name is required");
        }
        if (t.minValue() == null || t.minValue().signum() < 0) {
            throw Ops.badRequest("min_value must be zero or positive");
        }
        if (t.maxValue() != null && t.maxValue().compareTo(t.minValue()) <= 0) {
            throw Ops.badRequest("max_value must be greater than min_value");
        }
        if (t.onlineFee() == null || t.onlineFee().signum() < 0 || t.premiumFee() == null || t.premiumFee().signum() < 0) {
            throw Ops.badRequest("online_fee and premium_fee must be zero or positive");
        }
    }

    /** Các bậc liền nhau từ 0: bậc sau bắt đầu đúng ở max của bậc trước; chỉ bậc cuối được để trống max. */
    private static void validateCoverage(List<Tier> tiers) {
        if (tiers.isEmpty()) {
            throw Ops.badRequest("The schedule needs at least one tier");
        }
        if (tiers.get(0).min().signum() != 0) {
            throw Ops.badRequest("The first tier must start at 0");
        }
        for (int i = 0; i < tiers.size(); i++) {
            Tier t = tiers.get(i);
            boolean last = i == tiers.size() - 1;
            if (last && t.max() != null) {
                throw Ops.badRequest("The last tier must have no upper bound");
            }
            if (!last) {
                if (t.max() == null) {
                    throw Ops.badRequest("Only the last tier can have no upper bound");
                }
                if (t.max().compareTo(tiers.get(i + 1).min()) != 0) {
                    throw Ops.badRequest("Tiers must not overlap or leave gaps (" + t.name() + " ends at " + t.max().toPlainString()
                            + ", next starts at " + tiers.get(i + 1).min().toPlainString() + ")");
                }
            }
        }
    }

    static String userId(long id) {
        return PublicId.format(PublicId.USER, id);
    }
}
