-- Hàng đợi task theo đặc tả v0.8 mục 3.5 và 9.3 (BR-TASK-01, BR-TASK-02):
-- nhóm ngoài REVIEW không có lease; task 24 giờ không có thao tác thì cảnh báo Admin.
-- last_activity_at = lần cuối người giữ task thao tác (nhận, được giao, hoặc gọi API nghiệp vụ của task).
ALTER TABLE ops.staff_task ADD COLUMN last_activity_at TIMESTAMPTZ;
UPDATE ops.staff_task SET last_activity_at = claimed_at WHERE status = 'IN_PROGRESS';
CREATE INDEX ix_staff_task_in_progress_activity ON ops.staff_task (last_activity_at) WHERE status = 'IN_PROGRESS';
-- Thứ tự hàng đợi: hạn SLA gần nhất trước, bằng nhau thì task tạo sớm hơn trước (BR-TASK-04)
CREATE INDEX ix_staff_task_open_sla ON ops.staff_task (queue, sla_due_at NULLS LAST, created_at, task_id) WHERE status = 'OPEN';
