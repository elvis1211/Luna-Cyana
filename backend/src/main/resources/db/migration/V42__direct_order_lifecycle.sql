-- Vòng đời đơn Mua trên sàn theo đặc tả v0.8 mục 4.2-4.5 và 10.2 (BR-FP-01, BR-SEL-01, BR-CAN-01, BR-SHIP-01, BR-INV-09, BR-COD-01).
-- Mốc thời gian tính từ lúc Buyer đặt (orders.order_time). Trạng thái đơn: PENDING_CONFIRMATION (chờ Seller xác nhận) ->
-- CONFIRMED -> SHIPPING (GHN đã lấy hàng) -> DELIVERED -> COMPLETED; nhánh CANCELLED, RETURNING -> RETURNED.

-- confirmed_at, cancelled_at, cancelled_by, cancel_reason đã có từ V34; cancelled_by dùng BUYER/SELLER/SYSTEM/STAFF
ALTER TABLE commerce.orders
    ADD COLUMN confirmed_by            VARCHAR(10) CHECK (confirmed_by IS NULL OR confirmed_by IN ('SELLER', 'AUTO')),
    ADD COLUMN waybill_code            VARCHAR(100),
    ADD COLUMN waybill_created_at      TIMESTAMPTZ,
    ADD COLUMN waybill_warning_at      TIMESTAMPTZ,
    ADD COLUMN picked_up_at            TIMESTAMPTZ,
    ADD COLUMN pickup_delay_flagged_at TIMESTAMPTZ,
    ADD COLUMN completed_at            TIMESTAMPTZ,
    -- Điểm phạt Seller khi huỷ: NONE, APPLIED (đã trừ), PENDING_REVIEW (Seller ghi lý do bất khả kháng, chờ Staff xác minh), WAIVED
    ADD COLUMN cancel_penalty_points   INTEGER NOT NULL DEFAULT 0 CHECK (cancel_penalty_points >= 0),
    ADD COLUMN cancel_penalty_status   VARCHAR(20) NOT NULL DEFAULT 'NONE'
        CHECK (cancel_penalty_status IN ('NONE', 'APPLIED', 'PENDING_REVIEW', 'WAIVED')),
    -- Hàng giữ của đơn đã trả về kho (huỷ trước khi GHN lấy hàng): đánh dấu để chỉ cộng lại đúng một lần
    ADD COLUMN stock_released_at       TIMESTAMPTZ,
    -- Buyer yêu cầu huỷ trước khi GHN lấy hàng; Seller chấp thuận thì huỷ, không phạt hai bên
    ADD COLUMN cancel_request_status   VARCHAR(10) CHECK (cancel_request_status IS NULL OR cancel_request_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    ADD COLUMN cancel_request_reason   TEXT,
    ADD COLUMN cancel_requested_at     TIMESTAMPTZ,
    ADD COLUMN returned_at             TIMESTAMPTZ,
    ADD COLUMN return_cause            VARCHAR(20) CHECK (return_cause IS NULL OR return_cause IN ('DELIVERY_FAILED', 'BUYER_REFUSED'));

-- Payment có thêm REFUNDED (đặc tả mục 10.5)
ALTER TABLE commerce.orders DROP CONSTRAINT chk_orders_payment_status;
ALTER TABLE commerce.orders ADD CONSTRAINT chk_orders_payment_status
    CHECK (payment_status IN ('UNPAID', 'PENDING', 'PAID', 'HELD', 'REFUNDED'));

CREATE INDEX ix_orders_direct_lifecycle ON commerce.orders (order_status, order_time)
    WHERE source_type = 'DIRECT_SALE';

-- Buyer từ chối nhận hàng COD: phí ship hoàn là khoản nợ, trừ vào lần thanh toán sau (BR-COD-01, mục 4.5)
CREATE TABLE commerce.buyer_debt (
    debt_id          BIGSERIAL     PRIMARY KEY,
    buyer_id         BIGINT        NOT NULL REFERENCES identity.users (user_id),
    order_id         BIGINT        NOT NULL UNIQUE REFERENCES commerce.orders (order_id),
    amount           NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    reason           TEXT          NOT NULL,
    status           VARCHAR(20)   NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SETTLED', 'WRITTEN_OFF')),
    settled_order_id BIGINT REFERENCES commerce.orders (order_id),
    settled_at       TIMESTAMPTZ,
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX ix_buyer_debt_open ON commerce.buyer_debt (buyer_id) WHERE status = 'OPEN';

-- Phần nợ cũ được cộng vào đơn mới (để Buyer thấy rõ và để đánh dấu đã thu khi đơn được thanh toán)
ALTER TABLE commerce.orders ADD COLUMN debt_collected NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (debt_collected >= 0);
