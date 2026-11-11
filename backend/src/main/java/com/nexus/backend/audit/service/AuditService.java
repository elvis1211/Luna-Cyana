package com.nexus.backend.audit.service;

import com.nexus.backend.audit.AuditAction;
import com.nexus.backend.audit.dto.AuditLogListResponse;
import com.nexus.backend.audit.dto.AuditLogResponse;
import com.nexus.backend.audit.entity.AuditLog;
import com.nexus.backend.audit.repository.AuditLogRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.user.entity.User;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Nhật ký audit.audit_log (S-02, SCRUM-514, BR-STA-05). Chủ file: S-02; ticket khác chỉ gọi {@link #record}.
 * Bảng chỉ cho INSERT (trigger V24); không có hàm sửa hay xoá.
 */
@Service
public class AuditService {

    static final int DEFAULT_SIZE = 20;
    static final int MAX_SIZE = 100;
    private static final String AUDIT_PREFIX = "AUD";
    private static final Pattern TARGET_TYPE = Pattern.compile("[A-Z][A-Z_]{0,29}");
    /** Mã công khai dạng PRD-7, PRD-007: chuẩn hoá về PublicId.format để khớp giá trị đã lưu. */
    private static final Pattern PUBLIC_ID = Pattern.compile("([A-Z]+)-(\\d{1,18})");

    private final AuditLogRepository repository;
    private final UserRepository userRepository;
    private final ObjectMapper json;

    public AuditService(AuditLogRepository repository, UserRepository userRepository, ObjectMapper json) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.json = json;
    }

    /**
     * Ghi một dòng audit trong transaction của người gọi. CHỮ KÝ ĐÃ CHỐT (S-01, S-03, S-05 gọi): không đổi.
     * <p>
     * MANDATORY: không có transaction thì ném IllegalTransactionStateException (chủ ý, AC-03),
     * để thay đổi nghiệp vụ và audit luôn cùng commit hoặc cùng rollback.
     *
     * @param actorId    user thực hiện (bắt buộc). Việc do hệ thống chạy (TASK_LEASE_EXPIRED) truyền Staff bị ảnh hưởng,
     *                   xem {@link AuditAction#TASK_LEASE_EXPIRED}
     * @param action     hằng trong {@link AuditAction} (bắt buộc)
     * @param targetType loại đối tượng, vd USER, PRODUCT, AUCTION, TASK (bắt buộc)
     * @param targetId   mã công khai của đối tượng, vd PublicId.format(PublicId.PRODUCT, id) (bắt buộc)
     * @param reason     lý do; bắt buộc với {@link AuditAction#REASON_REQUIRED} (thiếu => 400)
     * @param evidence   bằng chứng, serialize thành JSONB (có thể null)
     * @param before     trạng thái trước, serialize thành JSONB (có thể null)
     * @param after      trạng thái sau, serialize thành JSONB (có thể null)
     * @throws IllegalArgumentException thiếu actorId/action/targetType/targetId (lỗi lập trình của nơi gọi)
     * @throws ApiException             400 nếu thiếu reason cho hành động bắt buộc lý do
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(Long actorId, String action, String targetType, String targetId, String reason,
                       Object evidence, Object before, Object after) {
        if (actorId == null) {
            throw new IllegalArgumentException("Audit actorId is required");
        }
        String act = required(action, "action");
        String type = required(targetType, "targetType");
        String id = required(targetId, "targetId");
        String why = reason == null || reason.isBlank() ? null : reason.trim();
        if (why == null && AuditAction.REASON_REQUIRED.contains(act)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Reason is required");
        }
        repository.save(new AuditLog(actorId, act, type, id, why, toJson(evidence), toJson(before), toJson(after),
                OffsetDateTime.now(ZoneOffset.UTC)));
    }

    /**
     * Tên cũ trong bản tạm của S-01. Giữ để StaffGroupService (file của S-01) chạy không phải sửa;
     * code mới gọi {@link #record}. MANDATORY cũng áp dụng vì proxy chặn ở chính hàm này.
     *
     * @deprecated dùng {@link #record}
     */
    @Deprecated
    @Transactional(propagation = Propagation.MANDATORY)
    public void log(Long actorId, String action, String targetType, String targetId, String reason,
                    Object evidence, Object beforeData, Object afterData) {
        record(actorId, action, targetType, targetId, reason, evidence, beforeData, afterData);
    }

    /**
     * GET /api/v1/admin/audit-logs. page bắt đầu từ 1, size mặc định 20, tối đa 100, mới nhất trước.
     * target_type: chữ in hoa và '_'; actor_id: USR-7 hoặc 7. Sai định dạng => 400.
     */
    @Transactional(readOnly = true)
    public AuditLogListResponse list(String targetType, String targetId, String actorId, Integer page, Integer size) {
        int p = page == null ? 1 : page;
        int s = size == null ? DEFAULT_SIZE : size;
        if (p < 1 || s < 1 || s > MAX_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        }
        String type = blankToNull(targetType);
        if (type != null) {
            type = type.toUpperCase(Locale.ROOT);
            if (!TARGET_TYPE.matcher(type).matches()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid filter: target_type");
            }
        }
        String target = normalizeTargetId(blankToNull(targetId));
        Long actor = null;
        String actorRaw = blankToNull(actorId);
        if (actorRaw != null) {
            actor = PublicId.parse(PublicId.USER, actorRaw);
            if (actor == null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid filter: actor_id");
            }
        }

        Page<AuditLog> rows = repository.search(type, target, actor, PageRequest.of(p - 1, s));
        List<Long> actorIds = rows.getContent().stream().map(AuditLog::getActorId).distinct().toList();
        Map<Long, String> names = actorIds.isEmpty() ? Map.of()
                : userRepository.findAllById(actorIds).stream()
                        .collect(Collectors.toMap(User::getUserId, User::getUserName));
        List<AuditLogResponse> data = rows.getContent().stream().map(toResponse(names)).toList();
        return new AuditLogListResponse(data, PaginationResponse.of(p, s, rows.getTotalElements()));
    }

    private Function<AuditLog, AuditLogResponse> toResponse(Map<Long, String> names) {
        return a -> new AuditLogResponse(
                PublicId.format(AUDIT_PREFIX, a.getAuditId()),
                new AuditLogResponse.Actor(PublicId.format(PublicId.USER, a.getActorId()), names.get(a.getActorId())),
                a.getAction(), a.getTargetType(), a.getTargetId(), a.getReason(),
                parse(a.getEvidence()), parse(a.getBeforeData()), parse(a.getAfterData()),
                a.getCreatedAt() == null ? null : a.getCreatedAt().withOffsetSameInstant(ZoneOffset.UTC));
    }

    /** "prd-7" và "PRD-007" cùng thành "PRD-007"; giá trị khác giữ nguyên để so khớp chính xác. */
    static String normalizeTargetId(String raw) {
        if (raw == null) {
            return null;
        }
        Matcher m = PUBLIC_ID.matcher(raw.toUpperCase(Locale.ROOT));
        return m.matches() ? PublicId.format(m.group(1), Long.parseLong(m.group(2))) : raw;
    }

    private String toJson(Object value) {
        return value == null ? null : json.writeValueAsString(value);
    }

    private JsonNode parse(String value) {
        return value == null ? null : json.readTree(value);
    }

    private static String required(String value, String name) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Audit " + name + " is required");
        }
        return value.trim();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
