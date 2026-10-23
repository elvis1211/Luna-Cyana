-- Checkout snapshots and wallet settlement. No demo users, products or wallet funds.
CREATE TABLE commerce.checkout_session (
    checkout_id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES identity.users(user_id),
    idempotency_key UUID NOT NULL,
    snapshot JSONB NOT NULL,
    request_hash VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, idempotency_key)
);
CREATE INDEX idx_checkout_user_created ON commerce.checkout_session(user_id, created_at DESC);

-- Checkout keeps the existing UI's free-form city/address, independently of profile's structured address.
CREATE TABLE commerce.checkout_address (
    user_id BIGINT PRIMARY KEY REFERENCES identity.users(user_id),
    address JSONB NOT NULL
);
ALTER TABLE commerce.orders
    ADD COLUMN address_snapshot JSONB,
    ADD COLUMN shipping_service VARCHAR(30),
    ADD COLUMN deposit_applied NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (deposit_applied >= 0);
ALTER TABLE trading.order_product
    ADD COLUMN product_snapshot JSONB,
    ADD COLUMN inventory_id BIGINT REFERENCES catalog.inventory(inventory_id);
CREATE TABLE commerce.auction_settlement (
    auction_id BIGINT PRIMARY KEY REFERENCES auction.auction(auction_id),
    product_id BIGINT NOT NULL UNIQUE REFERENCES catalog.product(product_id),
    order_id BIGINT NOT NULL REFERENCES commerce.orders(order_id),
    settled_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE commerce.order_status_history (
    history_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES commerce.orders(order_id),
    status VARCHAR(30) NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE commerce.wallet_transaction ADD COLUMN payment_id BIGINT REFERENCES commerce.payment(payment_id);
CREATE UNIQUE INDEX idx_wallet_payment_entry ON commerce.wallet_transaction(payment_id, transaction_type)
    WHERE payment_id IS NOT NULL;
-- A payment method is reference data, not test data; retain any existing active wallet method.
INSERT INTO commerce.payment_method(method_name, provider_code, status)
SELECT 'Nexus wallet', 'NEXUS_WALLET', 'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM commerce.payment_method WHERE provider_code='NEXUS_WALLET' AND status='ACTIVE');
