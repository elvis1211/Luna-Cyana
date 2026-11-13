-- Migration (S-04a): trạng thái duyệt sản phẩm + bản chỉnh sửa + lịch sử duyệt (BR-MOD-01, BR-MOD-02, BR-INV-01).
-- Không sửa V1-V25. Cột price vẫn NOT NULL trong sprint này (D9).
-- Chỉ thêm cột/bảng và các chốt chặn dữ liệu; API nộp duyệt (S-04b) và duyệt/từ chối (S-05) làm ở ticket khác.

-- 1) Cột mới trên catalog.product.
--    review_status mặc định DRAFT cho sản phẩm tạo sau này; dòng đã có lúc ADD COLUMN cũng nhận DRAFT nên phải cập nhật ngay ở bước 2.
ALTER TABLE catalog.product
    ADD COLUMN review_status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN sales_channel VARCHAR(20),
    ADD COLUMN reviewed_by   BIGINT REFERENCES identity.users(user_id) ON DELETE SET NULL,
    ADD COLUMN reviewed_at   TIMESTAMPTZ,
    ADD COLUMN reject_reason TEXT,
    ADD COLUMN submitted_at  TIMESTAMPTZ;

-- 2) AC-01: toàn bộ sản phẩm đang có trong DB (tạo trước V26) là hàng đã bán/đang bán -> APPROVED,
--    nếu không trang công khai sẽ trống. Phải nằm trong chính migration này, trước khi có bất kỳ dòng mới nào.
UPDATE catalog.product SET review_status = 'APPROVED';

-- 3) AC-04: chỉ nhận đúng các giá trị hợp lệ. sales_channel cho phép NULL (sản phẩm cũ chưa có kênh); giá trị khác bị DB từ chối.
ALTER TABLE catalog.product
    ADD CONSTRAINT ck_product_review_status
        CHECK (review_status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED')),
    ADD CONSTRAINT ck_product_sales_channel
        CHECK (sales_channel IN ('DIRECT_SALE', 'CONSIGNMENT'));

CREATE INDEX idx_product_review_status ON catalog.product (review_status);

-- 4) Bản chỉnh sửa của sản phẩm đã duyệt (BR-MOD-02): bản đang bán giữ nguyên cho tới khi bản sửa được duyệt.
CREATE TABLE catalog.product_revision (
    revision_id   BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id    BIGINT       NOT NULL REFERENCES catalog.product(product_id) ON DELETE CASCADE,
    status        VARCHAR(20)  NOT NULL DEFAULT 'PENDING_REVIEW',
    payload       JSONB        NOT NULL,
    submitted_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ck_product_revision_status CHECK (status IN ('PENDING_REVIEW', 'APPROVED', 'REJECTED'))
);

-- Mỗi sản phẩm tối đa 1 bản sửa đang chờ duyệt.
CREATE UNIQUE INDEX uq_product_revision_one_pending
    ON catalog.product_revision (product_id) WHERE status = 'PENDING_REVIEW';

-- 5) Lịch sử duyệt: mỗi lần duyệt hoặc từ chối một dòng. revision_id có giá trị khi quyết định là cho bản sửa.
CREATE TABLE catalog.product_review_history (
    history_id   BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id   BIGINT       NOT NULL REFERENCES catalog.product(product_id) ON DELETE CASCADE,
    decision     VARCHAR(20)  NOT NULL,
    reason       TEXT,
    -- Không FK tới identity.users: lịch sử phải giữ nguyên kể cả khi tài khoản reviewer bị xoá (giống audit.audit_log).
    reviewer_id  BIGINT       NOT NULL,
    decided_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    revision_id  BIGINT       REFERENCES catalog.product_revision(revision_id) ON DELETE SET NULL,
    CONSTRAINT ck_product_review_history_decision CHECK (decision IN ('APPROVED', 'REJECTED')),
    -- Từ chối bắt buộc có lý do (khớp ck_audit_log_reason_required ở V24).
    CONSTRAINT ck_product_review_history_reason
        CHECK (decision <> 'REJECTED' OR (reason IS NOT NULL AND btrim(reason) <> ''))
);

CREATE INDEX idx_product_review_history_product ON catalog.product_review_history (product_id, decided_at DESC);
