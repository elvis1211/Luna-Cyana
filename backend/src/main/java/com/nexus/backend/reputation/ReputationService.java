package com.nexus.backend.reputation;

import com.nexus.backend.common.exception.ApiException;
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
    private final JdbcTemplate jdbc;
    public ReputationService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public record ChangeResult(History history, boolean created) {}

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
            if (old.delta() != delta || !old.reason().equals(why) || !old.referenceType().equals(type) || !old.referenceId().equals(ref))
                throw new ApiException(HttpStatus.CONFLICT, "Reputation event key was already used for a different change");
            return new ChangeResult(old, false);
        }
        BigDecimal before = accounts.getFirst();
        BigDecimal after = before.add(BigDecimal.valueOf(delta));
        History entry = jdbc.queryForObject("""
                insert into identity.reputation_history(user_id,role,delta,reason,reference_type,reference_id,event_key,score_before,score_after)
                values (?,?,?,?,?,?,?,?,?) returning *
                """, ReputationService::history, userId, role.name(), delta, why, type, ref, key, before, after);
        jdbc.update("update identity.reputation_score set score=?,updated_at=clock_timestamp() where user_id=? and role=?",
                after, userId, role.name());
        return new ChangeResult(entry, true);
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
                rs.getBigDecimal("score"), rs.getObject("updated_at", OffsetDateTime.class)), userId);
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
                ReputationService::history, pagingArgs.toArray());
        return new ReputationResponse(scores, entries, PaginationResponse.of(page, size, total));
    }

    private static String required(String value, int max, String name) {
        if (value == null || value.isBlank() || value.trim().length() > max) throw new IllegalArgumentException("Invalid " + name);
        return value.trim();
    }
    private static History history(ResultSet rs, int ignored) throws SQLException {
        return new History(PublicId.format("REP", rs.getLong("history_id")), ReputationRole.valueOf(rs.getString("role")),
                rs.getInt("delta"), rs.getString("reason"), rs.getString("reference_type"), rs.getString("reference_id"),
                rs.getBigDecimal("score_before"), rs.getBigDecimal("score_after"), rs.getObject("created_at", OffsetDateTime.class));
    }
}
