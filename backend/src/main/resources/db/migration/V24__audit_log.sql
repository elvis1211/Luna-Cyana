-- Migration (S-02, SCRUM-514): nhật ký audit chỉ cho INSERT (BR-STA-05) và lưu lý do/bằng chứng khi huỷ phiên (gỡ GAP-AUC-05).
-- Thời gian lưu TIMESTAMPTZ (UTC). Không sửa V1-V23.

CREATE SCHEMA IF NOT EXISTS audit;

CREATE TABLE audit.audit_log (
    audit_id     BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Không FK tới identity.users: audit phải giữ nguyên kể cả khi tài khoản bị xoá,
    -- và ON DELETE SET NULL sẽ là một UPDATE bị trigger bên dưới chặn.
    actor_id     BIGINT       NOT NULL,
    action       VARCHAR(50)  NOT NULL CHECK (btrim(action) <> ''),
    target_type  VARCHAR(30)  NOT NULL CHECK (btrim(target_type) <> ''),
    target_id    VARCHAR(50)  NOT NULL CHECK (btrim(target_id) <> ''), -- mã công khai, vd PRD-120, USR-007
    reason       TEXT,
    evidence     JSONB,
    before_data  JSONB,
    after_data   JSONB,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- AC-04: từ chối sản phẩm và huỷ phiên bắt buộc có lý do.
    CONSTRAINT ck_audit_log_reason_required
        CHECK (action NOT IN ('PRODUCT_REJECTED', 'AUCTION_CANCELLED') OR (reason IS NOT NULL AND btrim(reason) <> ''))
);

CREATE INDEX idx_audit_log_target ON audit.audit_log (target_type, target_id, created_at);
CREATE INDEX idx_audit_log_actor ON audit.audit_log (actor_id, created_at);

-- AC-01: chặn UPDATE, DELETE (từng dòng) và TRUNCATE (cả bảng) ngay trong DB, kể cả khi chạy SQL tay.
CREATE OR REPLACE FUNCTION audit.reject_audit_log_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'audit.audit_log is append-only: % is not allowed', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER trg_audit_log_no_update_delete
    BEFORE UPDATE OR DELETE ON audit.audit_log
    FOR EACH ROW EXECUTE FUNCTION audit.reject_audit_log_change();

CREATE TRIGGER trg_audit_log_no_truncate
    BEFORE TRUNCATE ON audit.audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION audit.reject_audit_log_change();

-- Quyền xem audit chỉ cho ADMIN. AUDIT_LOG.VIEW đã có từ V13 và V23 đã gán; chạy lại không sao (ON CONFLICT).
INSERT INTO identity.permission (permission_name, code)
VALUES ('View audit logs', 'AUDIT_LOG.VIEW')
ON CONFLICT (code) DO NOTHING;

INSERT INTO identity.role_permission (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM identity.role r
JOIN identity.permission p ON p.code = 'AUDIT_LOG.VIEW'
WHERE r.role_name = 'ADMIN'
ON CONFLICT DO NOTHING;

-- GAP-AUC-05: huỷ phiên lưu lý do, bằng chứng (mảng URL), người huỷ và thời điểm huỷ.
ALTER TABLE auction.auction
    ADD COLUMN cancel_reason   TEXT,
    ADD COLUMN cancel_evidence JSONB,
    ADD COLUMN cancelled_by    BIGINT REFERENCES identity.users(user_id) ON DELETE SET NULL,
    ADD COLUMN cancelled_at    TIMESTAMPTZ;
