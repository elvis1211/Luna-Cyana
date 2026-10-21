-- Migration cho DATABASE ĐANG CHẠY (đã tạo từ Nexus.sql cũ): thêm trạng thái tài khoản + bảng OTP.
-- Nếu bạn tạo database MỚI từ Nexus.sql đã cập nhật thì KHÔNG cần chạy file này.
-- Idempotent: chạy lại nhiều lần không lỗi.
--   psql -U postgres -d Nexus -f database/otp_migration.sql

-- Tài khoản đã có sẵn coi như ĐÃ xác thực (DEFAULT TRUE lúc thêm cột để backfill),
-- sau đó đổi DEFAULT thành FALSE cho tài khoản tạo về sau.
ALTER TABLE identity.users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE identity.users ADD COLUMN IF NOT EXISTS is_locked   BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE identity.users ALTER COLUMN is_verified SET DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS identity.otp_code (
    otp_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES identity.users(user_id) ON DELETE CASCADE,
    purpose         VARCHAR(20) NOT NULL CHECK (purpose IN ('REGISTER', 'RESET_PASSWORD')),
    code_hash       VARCHAR(255) NOT NULL,
    expires_at      TIMESTAMPTZ NOT NULL,
    failed_attempts INT NOT NULL DEFAULT 0,
    consumed_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_otp_code_user_purpose ON identity.otp_code(user_id, purpose, created_at DESC);
