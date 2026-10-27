-- Provider integration state only. No credentials, demo accounts or funds.
ALTER TABLE catalog.product ADD COLUMN shipping_weight_grams INTEGER CHECK (shipping_weight_grams > 0);
CREATE TABLE commerce.vnpay_attempt (
    reference VARCHAR(32) PRIMARY KEY,
    checkout_id UUID NOT NULL UNIQUE REFERENCES commerce.checkout_session(checkout_id),
    user_id BIGINT NOT NULL REFERENCES identity.users(user_id),
    order_id BIGINT NOT NULL UNIQUE REFERENCES commerce.orders(order_id),
    payment_id BIGINT NOT NULL UNIQUE REFERENCES commerce.payment(payment_id),
    amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    state VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    gateway_transaction VARCHAR(100) UNIQUE,
    next_query_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '2 minutes',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE commerce.shipping_quote (
    checkout_id UUID PRIMARY KEY REFERENCES commerce.checkout_session(checkout_id),
    address JSONB NOT NULL,
    fee NUMERIC(18,2) NOT NULL CHECK (fee >= 0),
    payload JSONB NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE logistics.ghtk_dispatch (
    order_id BIGINT PRIMARY KEY REFERENCES commerce.orders(order_id),
    payload JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'QUEUED',
    tracking_number VARCHAR(100),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_error VARCHAR(255)
);
INSERT INTO commerce.payment_method(method_name,provider_code,status)
SELECT 'VNPay','VNPAY','ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM commerce.payment_method WHERE provider_code='VNPAY' AND status='ACTIVE');
