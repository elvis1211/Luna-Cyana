package com.nexus.backend.reputation;

import static com.nexus.backend.staffops.common.Ops.map;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffops.common.Ops;
import com.nexus.backend.staffops.common.OpsJdbc;
import com.nexus.backend.staffops.common.OpsSettings;
import com.nexus.backend.staffops.common.OpsTasks;
import com.nexus.backend.task.TaskTypes;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Khiếu nại điểm uy tín (BR-REP-03, đặc tả v0.8 mục 8.4): người dùng gửi trong 7 ngày kể từ khi bị trừ điểm,
 * SUPPORT nhận task REPUTATION_APPEAL và đề xuất chấp nhận/từ chối, ADMIN duyệt. Chấp nhận thì ghi một dòng đảo
 * trong sổ cái (hoàn đúng số điểm đã trừ), không xoá dòng cũ. Admin quyết định cuối, có thể khác đề xuất của SUPPORT.
 */
@Service
public class ReputationAppealService {

    public static final String PREFIX = "RAP";
    public static final String REF_TYPE = "REPUTATION_APPEAL";
    static final List<String> STATUSES = List.of("PENDING_SUPPORT", "PENDING_ADMIN", "APPROVED", "REJECTED");

    private final JdbcTemplate jdbc;
    private final ReputationService reputation;
    private final OpsTasks tasks;
    private final OpsSettings settings;
    private final AuditService audit;

    public ReputationAppealService(OpsJdbc opsJdbc, ReputationService reputation, OpsTasks tasks, OpsSettings settings, AuditService audit) {
        this.jdbc = opsJdbc.template();
        this.reputation = reputation;
        this.tasks = tasks;
        this.settings = settings;
        this.audit = audit;
    }

    // ------------------------------------------------------------------ Buyer / Seller

    @Transactional
    public Map<String, Object> create(long userId, String historyId, String reason) {
        long hid = Ops.parse("REP", Ops.required(historyId, "history_id"));
        String why = Ops.required(reason, "reason");
        if (why.length() > 2000) {
            throw Ops.badRequest("reason must be at most 2000 characters");
        }
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select h.* from identity.reputation_history h where h.history_id = ? and h.user_id = ?""", hid, userId);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> h = rows.get(0);
        if (((Number) h.get("delta")).intValue() >= 0 || REF_TYPE.equals(h.get("reference_type"))) {
            throw Ops.conflict("Only point deductions can be appealed");
        }
        OffsetDateTime deadline = ((OffsetDateTime) h.get("created_at")).plus(reputation.policy().appealWindow());
        if (Ops.now().isAfter(deadline)) {
            throw Ops.conflict("The appeal window for this deduction has closed");
        }
        long id;
        try {
            id = jdbc.queryForObject("""
                    insert into identity.reputation_appeal (user_id, role, history_id, reason, status)
                    values (?, ?, ?, ?, 'PENDING_SUPPORT') returning appeal_id""", Long.class, userId, h.get("role"), hid, why);
        } catch (DuplicateKeyException ex) {
            throw Ops.conflict("This deduction already has an appeal");
        }
        tasks.open(TaskTypes.REPUTATION_APPEAL, REF_TYPE, id, settings.slaSupport);
        return view(id, false);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listMine(long userId) {
        List<Long> ids = jdbc.queryForList("select appeal_id from identity.reputation_appeal where user_id = ? order by created_at desc",
                Long.class, userId);
        return map("data", ids.stream().map(id -> view(id, false)).toList());
    }

    // ------------------------------------------------------------------ Staff SUPPORT / ADMIN (đọc)

    @Transactional(readOnly = true)
    public Map<String, Object> list(String status) {
        String st = Ops.oneOf(status, "status", STATUSES);
        List<Long> ids = jdbc.queryForList("""
                select appeal_id from identity.reputation_appeal where (?::text is null or status = ?)
                order by created_at, appeal_id""", Long.class, st, st);
        Map<String, Object> counts = new java.util.LinkedHashMap<>();
        for (String s : STATUSES) {
            counts.put(s, jdbc.queryForObject("select count(*) from identity.reputation_appeal where status = ?", Long.class, s));
        }
        return map("data", ids.stream().map(id -> view(id, true)).toList(), "counts", counts);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> detail(String appealId) {
        return view(Ops.parse(PREFIX, appealId), true);
    }

    // ------------------------------------------------------------------ SUPPORT đề xuất

    @Transactional
    public Map<String, Object> propose(long staffId, String appealId, String recommendation, String note) {
        long id = Ops.parse(PREFIX, appealId);
        long taskId = tasks.requireHeld(TaskTypes.REPUTATION_APPEAL, REF_TYPE, id, staffId);
        Map<String, Object> a = lock(id);
        if (!"PENDING_SUPPORT".equals(a.get("status"))) {
            throw Ops.conflict("Appeal is not waiting for Support");
        }
        String rec = Ops.oneOf(Ops.required(recommendation, "recommendation"), "recommendation", List.of("ACCEPT", "REJECT"));
        String n = Ops.required(note, "note");
        jdbc.update("""
                update identity.reputation_appeal set status = 'PENDING_ADMIN', support_recommendation = ?, support_note = ?,
                       support_by = ?, support_at = now(), updated_at = now() where appeal_id = ?""", rec, n, staffId, id);
        tasks.complete(taskId, staffId, "PROPOSED_" + rec);
        audit.record(staffId, "REPUTATION_APPEAL_PROPOSED", REF_TYPE, PublicId.format(PREFIX, id), n, null,
                map("status", "PENDING_SUPPORT"), map("status", "PENDING_ADMIN", "recommendation", rec));
        notifyAdmins(id, rec);
        return view(id, true);
    }

    // ------------------------------------------------------------------ ADMIN duyệt

    @Transactional
    public Map<String, Object> decide(long adminId, String appealId, boolean approve, String note) {
        long id = Ops.parse(PREFIX, appealId);
        Map<String, Object> a = lock(id);
        if (!"PENDING_ADMIN".equals(a.get("status"))) {
            throw Ops.conflict("Appeal is not waiting for Admin");
        }
        String n = approve ? Ops.blankToNull(note) : Ops.required(note, "note");
        Long reversal = null;
        if (approve) {
            Map<String, Object> h = jdbc.queryForMap("select * from identity.reputation_history where history_id = ?", a.get("history_id"));
            int deducted = ((Number) h.get("delta")).intValue();
            ReputationService.ChangeResult r = reputation.changeScore(((Number) a.get("user_id")).longValue(),
                    ReputationRole.valueOf((String) a.get("role")), -deducted,
                    "Khiếu nại được chấp nhận, hoàn điểm của " + PublicId.format("REP", ((Number) h.get("history_id")).longValue()),
                    REF_TYPE, PublicId.format(PREFIX, id), "appeal-reversal:" + id);
            reversal = r.history() == null ? null : PublicId.parse("REP", r.history().historyId());
        }
        jdbc.update("""
                update identity.reputation_appeal set status = ?, admin_note = ?, admin_by = ?, admin_at = now(),
                       reversal_history_id = ?, updated_at = now() where appeal_id = ?""",
                approve ? "APPROVED" : "REJECTED", n, adminId, reversal, id);
        audit.record(adminId, approve ? "REPUTATION_APPEAL_APPROVED" : "REPUTATION_APPEAL_REJECTED", REF_TYPE,
                PublicId.format(PREFIX, id), n, null, map("status", "PENDING_ADMIN"),
                map("status", approve ? "APPROVED" : "REJECTED", "reversal_history_id",
                        reversal == null ? null : PublicId.format("REP", reversal)));
        return view(id, true);
    }

    // ------------------------------------------------------------------ nội bộ

    private Map<String, Object> lock(long id) {
        List<Map<String, Object>> rows = jdbc.queryForList("select * from identity.reputation_appeal where appeal_id = ? for update", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        return rows.get(0);
    }

    private void notifyAdmins(long id, String recommendation) {
        jdbc.update("""
                insert into ops.staff_notification (user_id, kind, title, body, link, source_key)
                select ru.user_id, 'REPUTATION_APPEAL', ?, ?, ?, 'rep-appeal:' || ? || ':' || ru.user_id
                from identity.role_user ru join identity.role r using (role_id) where upper(r.role_name) = 'ADMIN'
                on conflict (source_key) do nothing""",
                "Khiếu nại điểm uy tín chờ duyệt",
                "Bộ phận CSKH đề xuất " + ("ACCEPT".equals(recommendation) ? "chấp nhận" : "từ chối") + " khiếu nại " + PublicId.format(PREFIX, id),
                "/admin/reputation/appeals/" + PublicId.format(PREFIX, id), id);
    }

    /** staffView = true thêm tên người dùng và người xử lý; người dùng chỉ thấy hồ sơ của chính mình */
    private Map<String, Object> view(long id, boolean staffView) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select a.*, h.delta, h.reason as deduction_reason, h.reference_type, h.reference_id, h.created_at as deducted_at,
                       h.score_after as score_after_deduction, s.score as current_score,
                       coalesce(p.full_name, u.user_name) as user_name, u.user_mail, u.is_locked,
                       coalesce(sp.full_name, su.user_name) as support_name, coalesce(ap.full_name, au.user_name) as admin_name
                from identity.reputation_appeal a
                join identity.reputation_history h on h.history_id = a.history_id
                join identity.users u on u.user_id = a.user_id left join identity.profile p on p.user_id = a.user_id
                left join identity.reputation_score s on s.user_id = a.user_id and s.role = a.role
                left join identity.users su on su.user_id = a.support_by left join identity.profile sp on sp.user_id = a.support_by
                left join identity.users au on au.user_id = a.admin_by left join identity.profile ap on ap.user_id = a.admin_by
                where a.appeal_id = ?""", id);
        if (rows.isEmpty()) {
            throw Ops.notFound();
        }
        Map<String, Object> r = rows.get(0);
        Map<String, Object> v = map(
                "appeal_id", PublicId.format(PREFIX, id),
                "role", r.get("role"),
                "status", r.get("status"),
                "reason", r.get("reason"),
                "created_at", r.get("created_at"),
                "updated_at", r.get("updated_at"),
                "deduction", map("history_id", PublicId.format("REP", ((Number) r.get("history_id")).longValue()),
                        "delta", r.get("delta"), "reason", r.get("deduction_reason"), "reference_type", r.get("reference_type"),
                        "reference_id", r.get("reference_id"), "created_at", r.get("deducted_at")),
                "support", r.get("support_at") == null ? null : map("recommendation", r.get("support_recommendation"),
                        "note", r.get("support_note"), "at", r.get("support_at"), "by", staffView ? r.get("support_name") : null),
                "decision", r.get("admin_at") == null ? null : map("verdict", r.get("status"), "note", r.get("admin_note"),
                        "at", r.get("admin_at"), "by", staffView ? r.get("admin_name") : null,
                        "reversal_history_id", r.get("reversal_history_id") == null ? null
                                : PublicId.format("REP", ((Number) r.get("reversal_history_id")).longValue())));
        if (staffView) {
            v.put("user", map("user_id", PublicId.format(PublicId.USER, ((Number) r.get("user_id")).longValue()),
                    "name", r.get("user_name"), "email", r.get("user_mail"), "is_locked", r.get("is_locked"),
                    "current_score", r.get("current_score")));
        }
        return v;
    }
}
