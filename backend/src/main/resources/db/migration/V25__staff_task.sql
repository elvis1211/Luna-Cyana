-- Migration (S-03, SCRUM-515): hàng đợi task của Staff, có claim và lease (BR-TASK-01, BR-TASK-05).
-- queue = mã nhóm Staff (identity.staff_group, V23). task_type KHÔNG ràng buộc bằng CHECK: kiểm tra trong code
-- (TaskTypes) để sprint sau thêm loại mới không cần migration. Thời gian lưu TIMESTAMPTZ (UTC). Không sửa V1-V24.

CREATE SCHEMA IF NOT EXISTS ops;

CREATE TABLE ops.staff_task (
    task_id           BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    queue             VARCHAR(30)  NOT NULL
                      CHECK (queue IN ('SUPPORT', 'REVIEW', 'AUCTION', 'OPERATIONS', 'FINANCE')),
    task_type         VARCHAR(50)  NOT NULL CHECK (btrim(task_type) <> ''),
    ref_type          VARCHAR(30)  NOT NULL CHECK (btrim(ref_type) <> ''),
    ref_id            BIGINT       NOT NULL,
    status            VARCHAR(20)  NOT NULL DEFAULT 'OPEN'
                      CHECK (status IN ('OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED')),
    assignee_id       BIGINT       REFERENCES identity.users(user_id),
    claimed_at        TIMESTAMPTZ,
    -- Chỉ hàng có cấu hình app.task.lease.<QUEUE> mới có lease; tính từ lúc claim, không phải lúc tạo.
    lease_expires_at  TIMESTAMPTZ,
    -- SLA độc lập với lease, để trống trong sprint 4.
    sla_due_at        TIMESTAMPTZ,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    closed_at         TIMESTAMPTZ,
    result            VARCHAR(50),

    -- OPEN: chưa ai nhận. IN_PROGRESS: phải có người nhận và thời điểm nhận.
    CONSTRAINT ck_staff_task_open_unassigned
        CHECK (status <> 'OPEN' OR (assignee_id IS NULL AND claimed_at IS NULL)),
    CONSTRAINT ck_staff_task_in_progress_assigned
        CHECK (status <> 'IN_PROGRESS' OR (assignee_id IS NOT NULL AND claimed_at IS NOT NULL)),
    -- AC-05: task chưa nhận hoặc đã đóng không có lease.
    CONSTRAINT ck_staff_task_lease_only_in_progress
        CHECK (lease_expires_at IS NULL OR status = 'IN_PROGRESS'),
    CONSTRAINT ck_staff_task_closed_at
        CHECK ((status IN ('DONE', 'CANCELLED')) = (closed_at IS NOT NULL))
);

-- Một đối tượng chỉ có tối đa một task đang mở cho mỗi loại task.
CREATE UNIQUE INDEX ux_staff_task_active_ref
    ON ops.staff_task (task_type, ref_id)
    WHERE status IN ('OPEN', 'IN_PROGRESS');

-- Danh sách và claim-next theo FIFO trong từng hàng.
CREATE INDEX idx_staff_task_queue_status_created
    ON ops.staff_task (queue, status, created_at);

CREATE INDEX idx_staff_task_assignee
    ON ops.staff_task (assignee_id)
    WHERE status = 'IN_PROGRESS';

-- TaskLeaseScheduler chỉ quét task đang có lease.
CREATE INDEX idx_staff_task_lease
    ON ops.staff_task (lease_expires_at)
    WHERE status = 'IN_PROGRESS' AND lease_expires_at IS NOT NULL;
