-- Đợt 9 v0.8 (mục 4.1, BR-CART-01): giỏ hàng Mua trên sàn nhiều sản phẩm, nhiều Seller.
-- Thanh toán tách thành một đơn cho mỗi Seller (mỗi đơn có payment riêng, phí 6% + 3.000đ riêng).
-- VNPAY trả một lần cho cả nhóm (checkout_group + group_payment_attempt), ghi nhận và hoàn theo từng đơn. COD: mỗi đơn thu riêng.
-- Giỏ đấu giá cũ (commerce.cart / cart_product, lô quantity 1) giữ nguyên.

CREATE TABLE commerce.direct_cart_item (
    cart_item_id BIGSERIAL   PRIMARY KEY,
    user_id      BIGINT      NOT NULL REFERENCES identity.users (user_id),
    product_id   BIGINT      NOT NULL REFERENCES catalog.product (product_id),
    quantity     INTEGER     NOT NULL CHECK (quantity > 0),
    added_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, product_id)
);

CREATE TABLE commerce.checkout_group (
    group_id         BIGSERIAL     PRIMARY KEY,
    buyer_id         BIGINT        NOT NULL REFERENCES identity.users (user_id),
    idempotency_key  UUID          NOT NULL,
    payment_method   VARCHAR(10)   NOT NULL CHECK (payment_method IN ('VNPAY', 'COD')),
    total_amount     NUMERIC(18, 2) NOT NULL CHECK (total_amount >= 0),
    payment_deadline TIMESTAMPTZ,
    status           VARCHAR(20)   NOT NULL CHECK (status IN ('PAYMENT_PENDING', 'PAID', 'EXPIRED', 'PLACED')),
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    UNIQUE (buyer_id, idempotency_key)
);

ALTER TABLE commerce.orders ADD COLUMN checkout_group_id BIGINT REFERENCES commerce.checkout_group (group_id);
CREATE INDEX ix_orders_checkout_group ON commerce.orders (checkout_group_id) WHERE checkout_group_id IS NOT NULL;

CREATE TABLE commerce.group_payment_attempt (
    reference           VARCHAR(40)   PRIMARY KEY,
    group_id            BIGINT        NOT NULL REFERENCES commerce.checkout_group (group_id),
    user_id             BIGINT        NOT NULL REFERENCES identity.users (user_id),
    amount              NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
    payment_url         TEXT          NOT NULL,
    state               VARCHAR(20)   NOT NULL DEFAULT 'PENDING'
        CHECK (state IN ('PENDING', 'SUPERSEDED', 'SUCCESS', 'FAILED', 'EXPIRED', 'LATE_SUCCESS')),
    gateway_transaction VARCHAR(64),
    response_code       VARCHAR(10),
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    finished_at         TIMESTAMPTZ
);
CREATE INDEX ix_group_payment_attempt_group ON commerce.group_payment_attempt (group_id, state);
