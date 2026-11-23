-- Đợt 8 v0.8 (mục 7.2-7.6, BR-RET-01..03, BR-SHIP-02, BR-FEE-04, BR-FEE-05): Return / Support.
--  - Trả một phần theo số lượng (Mua trên sàn), hàng đấu giá trả nguyên lô.
--  - Hàng Mua trên sàn trả về Seller (Seller xác nhận đã nhận); hàng đấu giá/ký gửi trả về kho Luna Cyana (ops.return_package như cũ).
--  - Seller phản hồi trước khi Support quyết định; Support phân loại hư do vận chuyển / lỗi từ đầu, xác định ai chịu phí gửi trả.
--  - Buyer có 7 ngày gửi trả sau khi được chấp nhận; quá hạn tự đóng (CLOSED).
--  - Trạng thái khiếu nại GHN (demo); tiền bồi thường thuộc về Seller.

ALTER TABLE ops.complaint
    ADD COLUMN seller_id              BIGINT REFERENCES identity.users (user_id),
    ADD COLUMN quantity               INTEGER     NOT NULL DEFAULT 1 CHECK (quantity > 0),
    ADD COLUMN return_to              VARCHAR(20) NOT NULL DEFAULT 'WAREHOUSE' CHECK (return_to IN ('WAREHOUSE', 'SELLER')),
    ADD COLUMN seller_response        TEXT,
    ADD COLUMN seller_evidence        JSONB       NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN seller_responded_at    TIMESTAMPTZ,
    ADD COLUMN damage_cause           VARCHAR(20) CHECK (damage_cause IS NULL OR damage_cause IN ('TRANSPORT', 'ORIGINAL')),
    ADD COLUMN return_shipping_payer  VARCHAR(20) CHECK (return_shipping_payer IS NULL OR return_shipping_payer IN ('SELLER', 'GHN')),
    ADD COLUMN return_shipping_fee    NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (return_shipping_fee >= 0),
    ADD COLUMN ship_back_by           TIMESTAMPTZ,
    ADD COLUMN shipped_back_at        TIMESTAMPTZ,
    ADD COLUMN ship_back_tracking     VARCHAR(60),
    ADD COLUMN returned_at            TIMESTAMPTZ,
    ADD COLUMN return_condition_ok    BOOLEAN,
    ADD COLUMN return_received_note   TEXT,
    ADD COLUMN closed_at              TIMESTAMPTZ,
    ADD COLUMN ghn_claim_status       VARCHAR(20) NOT NULL DEFAULT 'NONE'
        CHECK (ghn_claim_status IN ('NONE', 'FILED', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'PAID')),
    ADD COLUMN ghn_claim_code         VARCHAR(60),
    ADD COLUMN ghn_claim_amount       NUMERIC(15, 2) CHECK (ghn_claim_amount IS NULL OR ghn_claim_amount >= 0),
    ADD COLUMN ghn_claim_note         TEXT,
    ADD COLUMN ghn_claim_updated_at   TIMESTAMPTZ,
    ADD COLUMN ghn_compensated_at     TIMESTAMPTZ,
    ADD COLUMN fee_refund             NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (fee_refund >= 0);

ALTER TABLE ops.complaint DROP CONSTRAINT complaint_status_check;
ALTER TABLE ops.complaint ADD CONSTRAINT complaint_status_check
    CHECK (status IN ('NEW', 'AWAITING_RETURN', 'REJECTED', 'REFUNDED', 'CLOSED'));

-- Khiếu nại bị từ chối hoặc tự đóng không chặn khiếu nại mới cho cùng sản phẩm
DROP INDEX ops.uq_complaint_open;
CREATE UNIQUE INDEX uq_complaint_open ON ops.complaint (order_id, product_id) WHERE status NOT IN ('REJECTED', 'CLOSED');
CREATE INDEX ix_complaint_ship_back ON ops.complaint (ship_back_by) WHERE status = 'AWAITING_RETURN' AND shipped_back_at IS NULL;

-- Điền seller và nơi nhận hàng trả cho khiếu nại cũ
UPDATE ops.complaint c SET seller_id = i.user_id
FROM catalog.inventory i WHERE i.product_id = c.product_id AND c.seller_id IS NULL;
UPDATE ops.complaint c SET return_to = 'SELLER'
FROM commerce.orders o WHERE o.order_id = c.order_id AND o.source_type = 'DIRECT_SALE'
  AND NOT EXISTS (SELECT 1 FROM ops.return_package r WHERE r.complaint_id = c.complaint_id);

-- Khoản giải ngân của đơn hoàn toàn bộ: huỷ (không chi)
ALTER TABLE commerce.payout DROP CONSTRAINT payout_status_check;
ALTER TABLE commerce.payout ADD CONSTRAINT payout_status_check
    CHECK (status IN ('NOT_ELIGIBLE', 'ELIGIBLE', 'ON_HOLD', 'RELEASED', 'CANCELLED'));
ALTER TABLE commerce.payout ADD COLUMN seller_charges NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (seller_charges >= 0);

-- Khoản Seller phải chịu (phí gửi trả khi lý do hợp lệ). Trừ vào khoản giải ngân chưa chi của Seller; chưa trừ được thì để OPEN.
CREATE TABLE commerce.seller_charge (
    charge_id         BIGSERIAL     PRIMARY KEY,
    seller_id         BIGINT        NOT NULL REFERENCES identity.users (user_id),
    complaint_id      BIGINT        UNIQUE REFERENCES ops.complaint (complaint_id),
    order_id          BIGINT        REFERENCES commerce.orders (order_id),
    kind              VARCHAR(30)   NOT NULL CHECK (kind IN ('RETURN_SHIPPING')),
    amount            NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    status            VARCHAR(20)   NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SETTLED')),
    settled_payout_id BIGINT REFERENCES commerce.payout (payout_id),
    settled_at        TIMESTAMPTZ,
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX ix_seller_charge_open ON commerce.seller_charge (seller_id) WHERE status = 'OPEN';
