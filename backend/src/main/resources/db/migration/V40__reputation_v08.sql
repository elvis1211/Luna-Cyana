-- Điểm uy tín theo đặc tả v0.8 mục 8 (BR-REP-01..03).

-- +2 điểm cho mỗi đơn sau 7 ngày không Return (tối đa 10 điểm/ngày). Mỗi (đơn, người, vai trò) xét đúng một lần;
-- awarded_points = 0 khi điểm đã ở trần 100 (vẫn đánh dấu để job không xét lại).
CREATE TABLE identity.reputation_award (
    order_id        BIGINT       NOT NULL REFERENCES commerce.orders (order_id),
    user_id         BIGINT       NOT NULL REFERENCES identity.users (user_id),
    role            VARCHAR(6)   NOT NULL CHECK (role IN ('BUYER', 'SELLER')),
    awarded_points  INTEGER      NOT NULL CHECK (awarded_points >= 0),
    history_id      BIGINT REFERENCES identity.reputation_history (history_id),
    awarded_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    PRIMARY KEY (order_id, user_id, role)
);
CREATE INDEX ix_reputation_award_daily ON identity.reputation_award (user_id, role, awarded_at);

-- Khiếu nại điểm: người dùng gửi trong 7 ngày kể từ khi bị trừ, SUPPORT đề xuất, ADMIN duyệt.
-- Chấp nhận thì ghi một dòng đảo trong sổ cái (reversal_history_id), không xoá dòng cũ.
CREATE TABLE identity.reputation_appeal (
    appeal_id              BIGSERIAL    PRIMARY KEY,
    user_id                BIGINT       NOT NULL REFERENCES identity.users (user_id),
    role                   VARCHAR(6)   NOT NULL CHECK (role IN ('BUYER', 'SELLER')),
    history_id             BIGINT       NOT NULL UNIQUE REFERENCES identity.reputation_history (history_id),
    reason                 TEXT         NOT NULL CHECK (btrim(reason) <> ''),
    status                 VARCHAR(20)  NOT NULL CHECK (status IN ('PENDING_SUPPORT', 'PENDING_ADMIN', 'APPROVED', 'REJECTED')),
    support_recommendation VARCHAR(10)  CHECK (support_recommendation IS NULL OR support_recommendation IN ('ACCEPT', 'REJECT')),
    support_note           TEXT,
    support_by             BIGINT REFERENCES identity.users (user_id),
    support_at             TIMESTAMPTZ,
    admin_note             TEXT,
    admin_by               BIGINT REFERENCES identity.users (user_id),
    admin_at               TIMESTAMPTZ,
    reversal_history_id    BIGINT REFERENCES identity.reputation_history (history_id),
    created_at             TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at             TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_reputation_appeal_user ON identity.reputation_appeal (user_id, created_at DESC);
CREATE INDEX ix_reputation_appeal_status ON identity.reputation_appeal (status, created_at);
