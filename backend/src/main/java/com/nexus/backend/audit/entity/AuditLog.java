package com.nexus.backend.audit.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.ColumnTransformer;
import org.hibernate.annotations.Immutable;

/**
 * Bảng audit.audit_log (V24). Chỉ INSERT: @Immutable để Hibernate không bao giờ sinh UPDATE,
 * và trigger trong DB chặn UPDATE/DELETE. Các cột JSONB giữ dạng chuỗi JSON đã serialize sẵn.
 */
@Entity
@Table(name = "audit_log", schema = "audit")
@Immutable
@Getter
@NoArgsConstructor
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "audit_id")
    private Long auditId;

    @Column(name = "actor_id", nullable = false, updatable = false)
    private Long actorId;

    @Column(name = "action", nullable = false, updatable = false, length = 50)
    private String action;

    @Column(name = "target_type", nullable = false, updatable = false, length = 30)
    private String targetType;

    @Column(name = "target_id", nullable = false, updatable = false, length = 50)
    private String targetId;

    @Column(name = "reason", updatable = false, columnDefinition = "TEXT")
    private String reason;

    @ColumnTransformer(write = "?::jsonb")
    @Column(name = "evidence", updatable = false, columnDefinition = "jsonb")
    private String evidence;

    @ColumnTransformer(write = "?::jsonb")
    @Column(name = "before_data", updatable = false, columnDefinition = "jsonb")
    private String beforeData;

    @ColumnTransformer(write = "?::jsonb")
    @Column(name = "after_data", updatable = false, columnDefinition = "jsonb")
    private String afterData;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    public AuditLog(Long actorId, String action, String targetType, String targetId, String reason,
                    String evidence, String beforeData, String afterData, OffsetDateTime createdAt) {
        this.actorId = actorId;
        this.action = action;
        this.targetType = targetType;
        this.targetId = targetId;
        this.reason = reason;
        this.evidence = evidence;
        this.beforeData = beforeData;
        this.afterData = afterData;
        this.createdAt = createdAt;
    }
}
