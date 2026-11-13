package com.nexus.backend.staff.product.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.task.service.StaffTaskService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.time.OffsetDateTime;

@Repository
class ProductReviewLease {
    private final JdbcTemplate jdbc;
    private final StaffTaskService taskService;

    ProductReviewLease(JdbcTemplate jdbc, StaffTaskService taskService) {
        this.jdbc = jdbc;
        this.taskService = taskService;
    }

    record Lease(long id, String type, long assignee, OffsetDateTime expiresAt, Long revisionId) {}

    Lease requireLease(long productId, long actorId, Long taskId) {
        String query = """
                select t.task_id, t.task_type, t.assignee_id, t.lease_expires_at, r.revision_id
                from ops.staff_task t
                left join catalog.product_revision r on t.task_type = 'PRODUCT_REVISION_REVIEW'
                    and r.product_id = ?
                    and t.ref_type = 'PRODUCT_REVISION' and t.ref_id = r.revision_id
                where t.queue = 'REVIEW' and t.status = 'IN_PROGRESS' and t.assignee_id = ?
                    and t.lease_expires_at > clock_timestamp()
                    and ((t.task_type = 'PRODUCT_REVIEW' and t.ref_type = 'PRODUCT'
                            and t.ref_id = ?)
                        or r.revision_id is not null)
                    and (?::bigint is null or t.task_id = ?)
                order by t.task_id
                limit 2
                """;
        var rows = jdbc.query(query, (rs, index) -> new Lease(rs.getLong("task_id"),
                rs.getString("task_type"), rs.getLong("assignee_id"),
                rs.getObject("lease_expires_at", OffsetDateTime.class),
                rs.getObject("revision_id", Long.class)), productId, actorId, productId, taskId, taskId);
        if (rows.size() == 1) {
            Lease lease = rows.getFirst();
            taskService.requireLease(lease.id(), actorId);
            return lease;
        }
        if (!Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from catalog.product where product_id = ?)", Boolean.class, productId))) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Product not found");
        }
        throw conflict();
    }

    void complete(Lease lease, String decision) {
        taskService.complete(lease.id(), lease.assignee(), decision);
    }

    private ApiException conflict() {
        return new ApiException(HttpStatus.CONFLICT, "Task is not assigned to you or the lease has expired");
    }
}
