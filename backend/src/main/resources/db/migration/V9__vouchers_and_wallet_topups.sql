CREATE TABLE commerce.voucher (
    code VARCHAR(40) PRIMARY KEY CHECK (code=upper(code)),
    description VARCHAR(255) NOT NULL DEFAULT '',
    discount_type VARCHAR(10) NOT NULL CHECK (discount_type IN ('FIXED','PERCENT')),
    discount_value NUMERIC(18,2) NOT NULL CHECK (discount_value > 0),
    min_subtotal NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (min_subtotal >= 0),
    max_discount NUMERIC(18,2) CHECK (max_discount > 0),
    max_uses INTEGER CHECK (max_uses > 0),
    per_user_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL CHECK (ends_at > starts_at),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CHECK (discount_type <> 'PERCENT' OR discount_value <= 100)
);
CREATE TABLE commerce.voucher_redemption (
    checkout_id UUID PRIMARY KEY REFERENCES commerce.checkout_session(checkout_id),
    code VARCHAR(40) NOT NULL REFERENCES commerce.voucher(code),
    user_id BIGINT NOT NULL REFERENCES identity.users(user_id),
    discount NUMERIC(18,2) NOT NULL CHECK (discount >= 0),
    status VARCHAR(10) NOT NULL CHECK (status IN ('RESERVED','USED','RELEASED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_voucher_redemption_code_user ON commerce.voucher_redemption(code,user_id,status);
ALTER TABLE commerce.orders
    ADD COLUMN voucher_code VARCHAR(40),
    ADD COLUMN discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0);

CREATE TABLE commerce.wallet_topup (
    reference VARCHAR(32) PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES identity.users(user_id),
    idempotency_key UUID NOT NULL,
    amount NUMERIC(18,2) NOT NULL CHECK (amount >= 10000 AND amount <= 50000000),
    status VARCHAR(10) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SUCCESS','FAILED')),
    payment_url TEXT NOT NULL,
    gateway_transaction VARCHAR(100) UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    paid_at TIMESTAMPTZ,
    next_query_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '2 minutes',
    UNIQUE (user_id,idempotency_key)
);
ALTER TABLE commerce.wallet_transaction ADD COLUMN topup_reference VARCHAR(32) UNIQUE REFERENCES commerce.wallet_topup(reference);
