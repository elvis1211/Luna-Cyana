package com.nexus.backend.audit.controller;

import com.nexus.backend.audit.dto.AuditLogListResponse;
import com.nexus.backend.audit.service.AuditService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Endpoint: /api/v1/admin/audit-logs — /admin/** chỉ ADMIN (SecurityConfig), thêm quyền AUDIT_LOG.VIEW.
 * Chỉ có GET: audit log không sửa, không xoá (S-02).
 */
@RestController
@RequestMapping("/api/v1/admin/audit-logs")
@PreAuthorize("hasAuthority('AUDIT_LOG.VIEW')")
@Tag(name = "Admin Audit Log", description = "Tra cứu ai đã làm gì (chỉ đọc)")
public class AdminAuditLogController {

    private final AuditService auditService;

    public AdminAuditLogController(AuditService auditService) {
        this.auditService = auditService;
    }

    @Operation(summary = "Danh sách audit log, mới nhất trước; lọc theo target_type, target_id, actor_id; page bắt đầu từ 1")
    @GetMapping
    public AuditLogListResponse list(
            @RequestParam(name = "target_type", required = false) String targetType,
            @RequestParam(name = "target_id", required = false) String targetId,
            @RequestParam(name = "actor_id", required = false) String actorId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return auditService.list(targetType, targetId, actorId, page, size);
    }
}
