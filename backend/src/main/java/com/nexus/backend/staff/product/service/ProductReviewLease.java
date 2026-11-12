package com.nexus.backend.staff.product.service;

import com.nexus.backend.common.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.time.OffsetDateTime;

/**
 * SCRUM-518 adapter for the V25 contract while SCRUM-515's shared service is pending.
 * Keep the task row locked until the caller commits the product decision.
 */
@Repository
class ProductReviewLease {
    private final JdbcTemplate jdbc;

    ProductReviewLease(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    record Lease(long id, String type, long assignee, OffsetDateTime expiresAt, Long revisionId) {}

    Lease requireLease(long productId, long actorId, boolean lock) {
        if (!Boolean.TRUE.equals(jdbc.queryForObject("""
                select to_regclass('ops.staff_task') is not null
                    and to_regclass('catalog.product_revision') is not null
                """, Boolean.class))) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Product review requires migrations V25 and V26");
        }

        String query = """
                select t.task_id, t.task_type, t.assignee_id, t.lease_expires_at, r.revision_id
                from ops.staff_task t
                left join catalog.product_revision r on t.task_type = 'PRODUCT_REVISION_REVIEW'
                    and r.product_id = ?
                    and ((t.ref_type in ('PRODUCT_REVISION', 'REVISION')
                            and t.ref_id::text ~* ('^(REV-)?0*' || r.revision_id || '$'))
                        or (t.ref_type = 'PRODUCT' and r.status = 'PENDING_REVIEW'
                            and t.ref_id::text ~* ('^(PRD-)?0*' || r.product_id || '$')))
                where t.queue = 'REVIEW' and t.status = 'IN_PROGRESS' and t.assignee_id = ?
                    and t.lease_expires_at > clock_timestamp()
                    and ((t.task_type = 'PRODUCT_REVIEW' and t.ref_type = 'PRODUCT'
                            and t.ref_id::text ~* ('^(PRD-)?0*' || cast(? as bigint) || '$'))
                        or r.revision_id is not null)
                order by t.task_id
                limit 2
                """ + (lock ? " for update of t" : "");
        var rows = jdbc.query(query, (rs, index) -> new Lease(rs.getLong("task_id"),
                rs.getString("task_type"), rs.getLong("assignee_id"),
                rs.getObject("lease_expires_at", OffsetDateTime.class),
                rs.getObject("revision_id", Long.class)), productId, actorId, productId);
        if (rows.size() == 1) {
            return rows.getFirst();
        }
        if (!Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from catalog.product where product_id = ?)", Boolean.class, productId))) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found");
        }
        throw conflict();
    }

    void complete(Lease lease) {
        int updated = jdbc.update("""
                update ops.staff_task set status = 'DONE', closed_at = clock_timestamp()
                where task_id = ? and assignee_id = ? and status = 'IN_PROGRESS'
                    and lease_expires_at > clock_timestamp()
                """, lease.id(), lease.assignee());
        if (updated != 1) {
            throw conflict();
        }
    }

    private ApiException conflict() {
        return new ApiException(HttpStatus.CONFLICT, "Task is not assigned to you or the lease has expired");
    }
}
