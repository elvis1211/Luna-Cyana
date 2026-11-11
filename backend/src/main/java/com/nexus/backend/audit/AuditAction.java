package com.nexus.backend.audit;

import java.util.Set;

/**
 * Mã hành động ghi vào audit.audit_log (S-02, SCRUM-514). Chủ file: S-02.
 * Ticket khác cần mã mới thì comment vào SCRUM-514 để S-02 thêm, không tự sửa file này.
 */
public final class AuditAction {

    public static final String TASK_CLAIMED = "TASK_CLAIMED";
    public static final String TASK_RELEASED = "TASK_RELEASED";
    /**
     * Do TaskLeaseScheduler ghi, không có người bấm. actor_id vẫn bắt buộc: truyền Staff đang giữ lease vừa hết hạn
     * (assignee trước khi thu hồi); after_data nên có "released_by": "SYSTEM" để phân biệt với TASK_RELEASED.
     */
    public static final String TASK_LEASE_EXPIRED = "TASK_LEASE_EXPIRED";
    public static final String TASK_REASSIGNED = "TASK_REASSIGNED";
    public static final String PRODUCT_APPROVED = "PRODUCT_APPROVED";
    public static final String PRODUCT_REJECTED = "PRODUCT_REJECTED";
    public static final String PROPOSAL_CREATED = "PROPOSAL_CREATED";
    public static final String AUCTION_SCHEDULED = "AUCTION_SCHEDULED";
    public static final String AUCTION_CANCELLED = "AUCTION_CANCELLED";
    public static final String INBOUND_RECEIVED = "INBOUND_RECEIVED";
    public static final String INBOUND_DISCREPANCY = "INBOUND_DISCREPANCY";
    public static final String STAFF_GROUPS_CHANGED = "STAFF_GROUPS_CHANGED";

    /** AC-04: các hành động bắt buộc có lý do (DB cũng chặn bằng ck_audit_log_reason_required, V24). */
    public static final Set<String> REASON_REQUIRED = Set.of(PRODUCT_REJECTED, AUCTION_CANCELLED);

    private AuditAction() {
    }
}
