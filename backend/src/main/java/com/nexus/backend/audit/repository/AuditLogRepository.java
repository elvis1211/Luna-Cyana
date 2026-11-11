package com.nexus.backend.audit.repository;

import com.nexus.backend.audit.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * Chỉ có save và đọc: cố ý không kế thừa JpaRepository/JpaSpecificationExecutor để không lộ hàm delete nào.
 */
public interface AuditLogRepository extends Repository<AuditLog, Long> {

    AuditLog save(AuditLog log);

    /** Lọc tuỳ chọn (null = bỏ qua), mới nhất trước; audit_id phá hoà khi cùng created_at (cùng transaction). */
    @Query(value = """
            select a from AuditLog a
            where (:targetType is null or a.targetType = :targetType)
              and (:targetId is null or a.targetId = :targetId)
              and (:actorId is null or a.actorId = :actorId)
            order by a.createdAt desc, a.auditId desc
            """,
            countQuery = """
            select count(a) from AuditLog a
            where (:targetType is null or a.targetType = :targetType)
              and (:targetId is null or a.targetId = :targetId)
              and (:actorId is null or a.actorId = :actorId)
            """)
    Page<AuditLog> search(@Param("targetType") String targetType, @Param("targetId") String targetId,
                          @Param("actorId") Long actorId, Pageable pageable);
}
