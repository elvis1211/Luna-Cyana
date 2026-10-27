-- Preserve historical GHTK shipments and migrations. New checkouts use GHN.
ALTER TABLE catalog.product
    ADD COLUMN shipping_length_cm INTEGER CHECK (shipping_length_cm > 0 AND shipping_length_cm <= 200),
    ADD COLUMN shipping_width_cm INTEGER CHECK (shipping_width_cm > 0 AND shipping_width_cm <= 200),
    ADD COLUMN shipping_height_cm INTEGER CHECK (shipping_height_cm > 0 AND shipping_height_cm <= 200);

CREATE TABLE logistics.ghn_dispatch (
    order_id BIGINT PRIMARY KEY REFERENCES commerce.orders(order_id),
    client_order_code VARCHAR(50) NOT NULL UNIQUE,
    payload JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'QUEUED',
    tracking_number VARCHAR(100),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_error VARCHAR(255)
);
