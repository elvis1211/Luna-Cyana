-- S5 đặt mua giá cố định (PAY-04, RES-01..RES-08). Chỉ đơn một sản phẩm, một Seller, không voucher (OPEN-04).
-- Giữ hàng = catalog.inventory.reserved_quantity + dòng trading.order_product; hạn giữ = commerce.orders.payment_deadline
-- (ghi một lần lúc tạo đơn, thanh toán lại không gia hạn - RES-04).

-- Phương thức COD: StaffFinanceService đọc đơn COD qua payment_method.provider_code = 'COD'.
INSERT INTO commerce.payment_method (method_name, provider_code, status)
SELECT 'Cash on delivery', 'COD', 'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM commerce.payment_method WHERE provider_code = 'COD' AND status = 'ACTIVE');

-- Idempotency-Key của request đặt mua: gửi lại cùng key trả đúng đơn đã tạo.
ALTER TABLE commerce.orders ADD COLUMN IF NOT EXISTS idempotency_key UUID;
CREATE UNIQUE INDEX IF NOT EXISTS ux_orders_buyer_idempotency
    ON commerce.orders (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

-- Job trả hàng về kho chỉ quét đơn bán trực tiếp đang chờ thanh toán VNPAY.
CREATE INDEX IF NOT EXISTS idx_orders_direct_hold
    ON commerce.orders (payment_deadline) WHERE source_type = 'DIRECT_SALE' AND order_status = 'PAYMENT_PENDING';

-- Mỗi lần mở VNPAY của đơn bán trực tiếp là một attempt (commerce.vnpay_attempt bắt buộc checkout_session nên không dùng chung).
-- Mã giao dịch có tiền tố 'DS' (chữ hoa) để IPN phân luồng: mã checkout là hex chữ thường, mã nạp ví bắt đầu bằng 'T'.
CREATE TABLE IF NOT EXISTS commerce.direct_payment_attempt (
    reference           VARCHAR(32)   PRIMARY KEY,
    order_id            BIGINT        NOT NULL REFERENCES commerce.orders (order_id),
    payment_id          BIGINT        NOT NULL REFERENCES commerce.payment (payment_id),
    user_id             BIGINT        NOT NULL REFERENCES identity.users (user_id),
    amount              NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    payment_url         TEXT          NOT NULL,
    state               VARCHAR(20)   NOT NULL DEFAULT 'PENDING'
        CHECK (state IN ('PENDING', 'SUPERSEDED', 'SUCCESS', 'FAILED', 'EXPIRED', 'LATE_SUCCESS')),
    gateway_transaction VARCHAR(100)  UNIQUE,
    response_code       VARCHAR(10),
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    finished_at         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_direct_payment_attempt_order ON commerce.direct_payment_attempt (order_id);
