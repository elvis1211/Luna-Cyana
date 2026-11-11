package com.nexus.backend.audit.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.OffsetDateTime;
import tools.jackson.databind.JsonNode;

/** Một dòng của GET /api/v1/admin/audit-logs. evidence/before_data/after_data trả nguyên JSON đã lưu. */
public record AuditLogResponse(
        @JsonProperty("audit_id") String auditId,
        @JsonProperty("actor") Actor actor,
        @JsonProperty("action") String action,
        @JsonProperty("target_type") String targetType,
        @JsonProperty("target_id") String targetId,
        @JsonProperty("reason") String reason,
        @JsonProperty("evidence") JsonNode evidence,
        @JsonProperty("before_data") JsonNode beforeData,
        @JsonProperty("after_data") JsonNode afterData,
        @JsonProperty("created_at") OffsetDateTime createdAt) {

    /** user_name null nếu tài khoản không còn. */
    public record Actor(
            @JsonProperty("user_id") String userId,
            @JsonProperty("user_name") String userName) {
    }
}
