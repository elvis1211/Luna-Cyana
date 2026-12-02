package com.nexus.backend.reputation;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.exception.CodedApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.reputation.ReputationResponse.History;
import com.nexus.backend.reputation.ReputationResponse.Score;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReputationService {
    /** Mã lỗi khi tài khoản ở mức Hạn chế/Khoá mà thao tác bị chặn (BR-REP-02) */
    public static final String RESTRICTED_CODE = "REPUTATION_RESTRICTED";

    private final JdbcTemplate jdbc;
    private final ReputationPolicy policy;
    public ReputationService(JdbcTemplate jdbc, ReputationPolicy policy) { this.jdbc = jdbc; this.policy = policy; }

    /** history = null và created = false khi điểm đã chạm trần/sàn nên không có thay đổi nào được ghi */
    public record ChangeResult(History history, boolean created) {}

    public ReputationPolicy policy() { return policy; }

    /** Điểm hiện tại của vai trò; null nếu user không có vai trò này */
    @Transactional(readOnly = true)
    public BigDecimal score(long userId, ReputationRole role) {
        return jdbc.query("select score from identity.reputation_score where user_id=? and role=?",
                (rs, i) -> rs.getBigDecimal(1), userId, role.name()).stream().findFirst().orElse(null);
    }

    /**
     * Chặn thao tác mới khi điểm dưới ngưỡng Hạn chế (20-49) hoặc đã Khoá (dưới 20), BR-REP-02.
     * Buyer: bid mới, Auto-bid, Mua ngay. Seller: đăng sản phẩm mới, ký gửi mới. Không ảnh hưởng nghĩa vụ đang chạy.
     */
    @Transactional(readOnly = true)
    public void requireNotRestricted(long userId, ReputationRole role, String action) {
        BigDecimal score = score(userId, role);
        if (score == null) {
            return;
        }
        ReputationPolicy.Level level = policy.level(score);
        if (level == ReputationPolicy.Level.RESTRICTED || level == ReputationPolicy.Level.LOCKED) {
            throw new CodedApiException(HttpStatus.FORBIDDEN, RESTRICTED_CODE,
                    "Your reputation score is too low to " + action,
                    java.util.Map.of("score", score, "level", level.name(), "restricted_below", policy.restrictedBelow()));
        }
    }

    /** Stable S-27 contract. The caller owns the transaction; eventKey identifies one business event. */
    @Transactional(propagation = Propagation.MANDATORY)
    public ChangeResult changeScore(Long userId, ReputationRole role, int delta, String reason,
                                    String referenceType, String referenceId, String eventKey) {
        if (userId == null || role == null || delta == 0) throw new IllegalArgumentException("User, role and nonzero delta are required");
        String why = required(reason, 1000, "reason");
        String type = required(referenceType, 30, "referenceType");
        if (!type.matches("[A-Z][A-Z_]{0,29}")) throw new IllegalArgumentException("Invalid referenceType");
        String ref = required(referenceId, 100, "referenceId");
        String key = required(eventKey, 150, "eventKey");
        // Serialize both duplicate events and distinct changes for this role without locking the other role.
        var accounts = jdbc.queryForList("""
                select s.score from identity.reputation_score s where s.user_id=? and s.role=?
                and exists(select 1 from identity.role_user ru join identity.role r using(role_id)
                           where ru.user_id=s.user_id and upper(r.role_name)=s.role)
                for update of s
                """, BigDecimal.class, userId, role.name());
        if (accounts.isEmpty()) throw new ApiException(HttpStatus.FORBIDDEN, "User does not have this reputation role");
        List<History> existing = jdbc.query("select * from identity.reputation_history where user_id=? and role=? and event_key=?",
                ReputationService::history, userId, role.name(), key);
        if (!existing.isEmpty()) {
            History old = existing.getFirst();
            // Dòng cũ có thể đã bị kẹp theo trần/sàn nên chỉ so chiều thay đổi, không so đúng độ lớn
            if (Integer.signum(old.delta()) != Integer.signum(delta) || Math.abs(old.delta()) > Math.abs(delta)
                    || !old.reason().equals(why) || !old.referenceType().equals(type) || !old.referenceId().equals(ref))
                throw new ApiException(HttpStatus.CONFLICT, "Reputation event key was already used for a different change");
            return new ChangeResult(old, false);
        }
        BigDecimal before = accounts.getFirst();
        // Trần 100, sàn 0 (BR-REP-01): ghi đúng phần điểm thực sự thay đổi
        int applied = policy.clampDelta(before, delta);
        if (applied == 0) {
            return new ChangeResult(null, false);
        }
        BigDecimal after = before.add(BigDecimal.valueOf(applied));
        History entry = jdbc.queryForObject("""
                insert into identity.reputation_history(user_id,role,delta,reason,reference_type,reference_id,event_key,score_before,score_after)
                values (?,?,?,?,?,?,?,?,?) returning *
                """, ReputationService::history, userId, role.name(), applied, why, type, ref, key, before, after);
        jdbc.update("update identity.reputation_score set score=?,updated_at=clock_timestamp() where user_id=? and role=?",
                after, userId, role.name());
        if (before.compareTo(policy.lockedBelow()) >= 0 && after.compareTo(policy.lockedBelow()) < 0) {
            autoLock(userId, role, entry, after);
        }
        return new ChangeResult(entry, true);
    }

    /** Dưới 20 điểm: khoá tài khoản và báo mọi Admin (BR-REP-02). Mở khoá do Admin làm, bắt buộc đặt điểm từ 20 trở lên. */
    private void autoLock(long userId, ReputationRole role, History entry, BigDecimal after) {
        jdbc.update("update identity.users set is_locked = true where user_id = ?", userId);
        String who = jdbc.query("""
                select coalesce(p.full_name, u.user_name, u.user_mail) from identity.users u
                left join identity.profile p on p.user_id = u.user_id where u.user_id = ?""",
                (rs, i) -> rs.getString(1), userId).stream().findFirst().orElse("#" + userId);
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select ru.user_id, 'ACCOUNT_AUTO_LOCKED', ?, ?, ?, 'rep-lock:' || ? || ':' || ru.user_id
                from identity.role_user ru join identity.role r using (role_id)
                where upper(r.role_name) = 'ADMIN'
                on conflict (source_key) do nothing""",
                "Tài khoản bị khoá tự động do điểm uy tín",
                who + " (" + (role == ReputationRole.SELLER ? "người bán" : "người mua") + ") còn " + after.stripTrailingZeros().toPlainString()
                        + " điểm, dưới ngưỡng " + policy.lockedBelow().toPlainString() + ". Lý do lần trừ gần nhất: " + entry.reason(),
                "/admin/reputation/users/" + PublicId.format(PublicId.USER, userId),
                entry.historyId());
    }

    /** One snapshot for the score, history page and total, always scoped to the authenticated owner. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ReputationResponse me(Long userId, ReputationRole role, int page, int size) {
        if (page < 1 || size < 1 || size > 100) throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid page or size (page >= 1, 1 <= size <= 100)");
        List<Score> scores = jdbc.query("""
                select s.* from identity.reputation_score s where s.user_id=?
                and exists(select 1 from identity.role_user ru join identity.role r using(role_id)
                           where ru.user_id=s.user_id and upper(r.role_name)=s.role)
                order by s.role
                """, (rs, i) -> new Score(ReputationRole.valueOf(rs.getString("role")), rs.getBigDecimal("initial_score"),
                rs.getBigDecimal("score"), rs.getObject("updated_at", OffsetDateTime.class),
                policy.level(rs.getBigDecimal("score")).name()), userId);
        if (role != null) scores = scores.stream().filter(s -> s.role() == role).toList();
        if (scores.isEmpty()) throw new ApiException(HttpStatus.FORBIDDEN, "No reputation role available");
        String filter = " from identity.reputation_history h where h.user_id=? and exists("
                + "select 1 from identity.role_user ru join identity.role r using(role_id) where ru.user_id=h.user_id and upper(r.role_name)=h.role)";
        if (role != null) filter += " and h.role=?";
        Object[] args = role == null ? new Object[]{userId} : new Object[]{userId, role.name()};
        long total = jdbc.queryForObject("select count(*)" + filter, Long.class, args);
        var pagingArgs = new java.util.ArrayList<>(List.of(args));
        pagingArgs.add(size);
        pagingArgs.add(((long) page - 1) * size);
        List<History> entries = jdbc.query("select h.*" + filter + " order by h.created_at desc,h.history_id desc limit ? offset ?",
                this::historyWithAppeal, pagingArgs.toArray());
        return new ReputationResponse(scores, entries, PaginationResponse.of(page, size, total));
    }

    private static String required(String value, int max, String name) {
        if (value == null || value.isBlank() || value.trim().length() > max) throw new IllegalArgumentException("Invalid " + name);
        return value.trim();
    }
    static History history(ResultSet rs, int ignored) throws SQLException {
        return new History(PublicId.format("REP", rs.getLong("history_id")), ReputationRole.valueOf(rs.getString("role")),
                rs.getInt("delta"), rs.getString("reason"), rs.getString("reference_type"), rs.getString("reference_id"),
                rs.getBigDecimal("score_before"), rs.getBigDecimal("score_after"), rs.getObject("created_at", OffsetDateTime.class), null);
    }

    /** Dòng trừ điểm (trừ dòng đảo của khiếu nại) kèm hạn gửi khiếu nại */
    History historyWithAppeal(ResultSet rs, int i) throws SQLException {
        History h = history(rs, i);
        if (h.delta() >= 0 || "REPUTATION_APPEAL".equals(h.referenceType())) {
            return h;
        }
        return new History(h.historyId(), h.role(), h.delta(), h.reason(), h.referenceType(), h.referenceId(), h.scoreBefore(),
                h.scoreAfter(), h.createdAt(), h.createdAt().plus(policy.appealWindow()));
    }
}
