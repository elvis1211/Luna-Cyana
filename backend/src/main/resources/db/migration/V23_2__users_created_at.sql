-- Migration (S-01, SCRUM-513): thời điểm tạo tài khoản, dùng cho created_at của GET /api/v1/admin/staff.
-- Tài khoản đã có không biết ngày tạo thật nên nhận thời điểm chạy migration. Lưu TIMESTAMPTZ (UTC).
-- File riêng vì V23 và V23_1 đã chạy trên DB dev, sửa lại sẽ lệch checksum Flyway.
ALTER TABLE identity.users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
