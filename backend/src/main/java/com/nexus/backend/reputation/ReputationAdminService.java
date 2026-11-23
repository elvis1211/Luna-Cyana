package com.nexus.backend.reputation;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsJdbc;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Admin quản lý điểm uy tín (BR-REP-03, đặc tả v0.8 mục 8.4 và 9.2): xem điểm, điều chỉnh thủ công kèm lý do,
 * mở khoá tài khoản bị khoá tự động với điểm mới bắt buộc từ 20 trở lên. Mọi thay đổi ghi sổ cái và audit.
 */
@Service
public class ReputationAdminService {

    static final String REF_ADJUST = "ADMIN_ADJUSTMENT";

    private final JdbcTemplate jdbc;
    private final ReputationService reputation;
    private final AuditService audit;

    public ReputationAdminService(OpsJdbc opsJdbc, ReputationService reputation, AuditService audit) {
        this.jdbc = opsJdbc.template();
        this.reputation = reputation;
        this.audit = audit;
    }

    /** Danh sách Buyer/Seller kèm điểm và mức; lọc theo vai trò, mức, đang khoá, từ khoá (tên, email, mã) */
    @Transactional(readOnly = true)
    public Map<String, Object> list(String role, String level, Boolean locked, String q, Integer page, Integer size) {
        String r = Ops.oneOf(role, "role", List.of("BUYER", "SELLER"));
        String lv = Ops.oneOf(level, "level", List.of("NORMAL", "WARNING", "RESTRICTED", "LOCKED"));
        String keyword = Ops.blankToNull(q);
        int p = Ops.page(page);
        int s = Ops.size(size);
        List<Map<String, Object>> all = jdbc.query("""
                select s.user_id, s.role, s.score, s.updated_at, u.user_mail, u.is_locked, coalesce(pr.full_name, u.user_name) as name
                from identity.reputation_score s
                join identity.users u on u.user_id = s.user_id left join identity.profile pr on pr.user_id = s.user_id
                where exists (select 1 from identity.role_user ru join identity.role ro using (role_id)
                              where ru.user_id = s.user_id and upper(ro.role_name) = s.role)
                  and (?::text is null or s.role = ?)
                order by s.score, s.user_id""", (rs, i) -> {
            BigDecimal score = rs.getBigDecimal("score");
            return map("user_id", PublicId.format(PublicId.USER, rs.getLong("user_id")), "role", rs.getString("role"),
                    "name", rs.getString("name"), "email", rs.getString("user_mail"), "score", score,
                    "level", reputation.policy().level(score).name(), "is_locked", rs.getBoolean("is_locked"),
                    "updated_at", rs.getObject("updated_at", java.time.OffsetDateTime.class));
        }, r, r);
        List<Map<String, Object>> filtered = all.stream()
                .filter(m -> lv == null || lv.equals(m.get("level")))
                .filter(m -> locked == null || locked.equals(m.get("is_locked")))
                .filter(m -> Ops.matches(keyword, (String) m.get("name"), (String) m.get("email"), (String) m.get("user_id")))
                .toList();
        int from = Math.min((p - 1) * s, filtered.size());
        return map("data", filtered.subList(from, Math.min(from + s, filtered.size())),
                "pagination", map("page", p, "size", s, "total", filtered.size()));
    }

    /** Điểm từng vai trò và 50 dòng sổ cái gần nhất */
    @Transactional(readOnly = true)
    public Map<String, Object> detail(String userId) {
        long id = Ops.parse(PublicId.USER, userId);
        Map<String, Object> user = user(id);
        List<Map<String, Object>> scores = jdbc.query("select role, score, updated_at from identity.reputation_score where user_id = ? order by role",
                (rs, i) -> map("role", rs.getString("role"), "score", rs.getBigDecimal("score"),
                        "level", reputation.policy().level(rs.getBigDecimal("score")).name(),
                        "updated_at", rs.getObject("updated_at", java.time.OffsetDateTime.class)), id);
        List<ReputationResponse.History> history = jdbc.query("""
                select * from identity.reputation_history where user_id = ? order by created_at desc, history_id desc limit 50""",
                reputation::historyWithAppeal, id);
        user.put("scores", scores);
        user.put("history", history);
        return user;
    }

    /** Điều chỉnh điểm thủ công, bắt buộc lý do; điểm vẫn bị kẹp trong 0-100 */
    @Transactional
    public Map<String, Object> adjust(long adminId, String userId, String role, Integer delta, String reason) {
        long id = Ops.parse(PublicId.USER, userId);
        ReputationRole r = role(id, role);
        if (delta == null || delta == 0) {
            throw Ops.badRequest("delta must be a nonzero integer");
        }
        String why = Ops.required(reason, "reason");
        BigDecimal before = reputation.score(id, r);
        ReputationService.ChangeResult result = reputation.changeScore(id, r, delta, "Admin điều chỉnh: " + why, REF_ADJUST,
                PublicId.format(PublicId.USER, adminId), "admin-adjust:" + UUID.randomUUID());
        audit.record(adminId, "REPUTATION_ADJUSTED", "USER", PublicId.format(PublicId.USER, id), why, null,
                map("role", r.name(), "score", before),
                map("role", r.name(), "score", reputation.score(id, r), "requested_delta", delta,
                        "applied_delta", result.history() == null ? 0 : result.history().delta()));
        return detail(PublicId.format(PublicId.USER, id));
    }

    /** Mở khoá tài khoản: điểm mới bắt buộc từ ngưỡng khoá (20) đến trần (100), ghi sổ cái phần chênh lệch */
    @Transactional
    public Map<String, Object> unlock(long adminId, String userId, String role, BigDecimal score, String reason) {
        long id = Ops.parse(PublicId.USER, userId);
        ReputationRole r = role(id, role);
        String why = Ops.required(reason, "reason");
        ReputationPolicy policy = reputation.policy();
        if (score == null || score.stripTrailingZeros().scale() > 0
                || score.compareTo(policy.lockedBelow()) < 0 || score.compareTo(policy.max()) > 0) {
            throw Ops.badRequest("score must be a whole number from " + policy.lockedBelow().toPlainString()
                    + " to " + policy.max().toPlainString());
        }
        Boolean isLocked = jdbc.queryForObject("select is_locked from identity.users where user_id = ? for update", Boolean.class, id);
        if (!Boolean.TRUE.equals(isLocked)) {
            throw Ops.conflict("Account is not locked");
        }
        BigDecimal before = reputation.score(id, r);
        int delta = score.subtract(before).intValue();
        if (delta != 0) {
            reputation.changeScore(id, r, delta, "Admin mở khoá tài khoản, đặt điểm " + score.toPlainString() + ": " + why,
                    REF_ADJUST, PublicId.format(PublicId.USER, adminId), "admin-unlock:" + UUID.randomUUID());
        }
        jdbc.update("update identity.users set is_locked = false where user_id = ?", id);
        audit.record(adminId, "REPUTATION_UNLOCKED", "USER", PublicId.format(PublicId.USER, id), why, null,
                map("role", r.name(), "score", before, "is_locked", true),
                map("role", r.name(), "score", reputation.score(id, r), "is_locked", false));
        return detail(PublicId.format(PublicId.USER, id));
    }

    // ------------------------------------------------------------------ nội bộ

    private Map<String, Object> user(long id) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select u.user_id, u.user_mail, u.is_locked, coalesce(p.full_name, u.user_name) as name
                from identity.users u left join identity.profile p on p.user_id = u.user_id where u.user_id = ?""", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> r = rows.get(0);
        return new java.util.LinkedHashMap<>(map("user_id", PublicId.format(PublicId.USER, id), "name", r.get("name"),
                "email", r.get("user_mail"), "is_locked", r.get("is_locked")));
    }

    /** Vai trò có điểm của user; mỗi tài khoản chỉ một vai trò nên role tuỳ chọn, chỉ bắt buộc khi có nhiều */
    private ReputationRole role(long id, String role) {
        List<String> roles = new ArrayList<>(jdbc.queryForList("""
                select s.role from identity.reputation_score s where s.user_id = ?
                  and exists (select 1 from identity.role_user ru join identity.role ro using (role_id)
                              where ru.user_id = s.user_id and upper(ro.role_name) = s.role) order by s.role""", String.class, id));
        if (roles.isEmpty()) {
            throw Ops.notFound();
        }
        String wanted = Ops.oneOf(role, "role", List.of("BUYER", "SELLER"));
        if (wanted == null) {
            if (roles.size() > 1) {
                throw Ops.badRequest("role is required");
            }
            return ReputationRole.valueOf(roles.get(0));
        }
        if (!roles.contains(wanted)) {
            throw Ops.notFound();
        }
        return ReputationRole.valueOf(wanted);
    }
}
