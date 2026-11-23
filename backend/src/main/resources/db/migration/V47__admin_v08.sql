-- Đợt 10 v0.8: backend cho các trang Admin.
-- 1) Biểu phí ký gửi có phiên bản (mục 5.2, 7.5, BR-FEE-01/03): Admin soạn bản nháp rồi áp dụng. Báo giá lưu phiên bản biểu phí
--    lúc gửi để sửa biểu phí không đổi nghĩa vụ của hồ sơ cũ (mục 5.3). Chưa có bản nào áp dụng thì dùng mức trong cấu hình.
-- 2) Nhật ký webhook VNPAY IPN để Admin đối soát và phát lại lần xử lý lỗi.

CREATE TABLE ops.fee_schedule (
    schedule_id    BIGSERIAL    PRIMARY KEY,
    version        INTEGER      NOT NULL UNIQUE,
    status         VARCHAR(20)  NOT NULL CHECK (status IN ('DRAFT', 'ACTIVE', 'ARCHIVED')),
    note           TEXT,
    created_by     BIGINT       NOT NULL REFERENCES identity.users (user_id),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    published_by   BIGINT REFERENCES identity.users (user_id),
    published_at   TIMESTAMPTZ,
    archived_at    TIMESTAMPTZ
);
-- Tối đa một bản nháp và một bản đang áp dụng
CREATE UNIQUE INDEX ux_fee_schedule_draft ON ops.fee_schedule (status) WHERE status IN ('DRAFT', 'ACTIVE');

CREATE TABLE ops.fee_schedule_tier (
    tier_id      BIGSERIAL     PRIMARY KEY,
    schedule_id  BIGINT        NOT NULL REFERENCES ops.fee_schedule (schedule_id) ON DELETE CASCADE,
    name         VARCHAR(80)   NOT NULL,
    min_value    NUMERIC(18, 2) NOT NULL CHECK (min_value >= 0),
    max_value    NUMERIC(18, 2) CHECK (max_value IS NULL OR max_value > min_value),
    online_fee   NUMERIC(18, 2) NOT NULL CHECK (online_fee >= 0),
    premium_fee  NUMERIC(18, 2) NOT NULL CHECK (premium_fee >= 0),
    note         TEXT
);
CREATE INDEX ix_fee_schedule_tier_schedule ON ops.fee_schedule_tier (schedule_id, min_value);

ALTER TABLE ops.consignment_proposal ADD COLUMN fee_schedule_version INTEGER;

CREATE TABLE ops.webhook_event (
    event_id         BIGSERIAL    PRIMARY KEY,
    source           VARCHAR(20)  NOT NULL CHECK (source IN ('VNPAY', 'GHN')),
    event_type       VARCHAR(60)  NOT NULL,
    reference        VARCHAR(80),
    received_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    http_method      VARCHAR(10)  NOT NULL,
    endpoint         VARCHAR(200) NOT NULL,
    source_ip        VARCHAR(64),
    signature_valid  BOOLEAN      NOT NULL,
    payload          JSONB        NOT NULL,
    result           VARCHAR(20)  NOT NULL CHECK (result IN ('SUCCESS', 'DUPLICATE', 'FAILED', 'REJECTED')),
    response_code    VARCHAR(10),
    result_note      TEXT,
    attempts         INTEGER      NOT NULL DEFAULT 1,
    last_attempt_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_webhook_event_received ON ops.webhook_event (received_at DESC);
CREATE INDEX ix_webhook_event_reference ON ops.webhook_event (reference);
