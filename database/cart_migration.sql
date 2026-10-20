-- Run after Nexus.sql. Existing cart rows are retained; legacy rows without an
-- auction reference are unavailable until reconciled with auction settlement.
BEGIN;
ALTER TABLE trading.cart_product
    ADD COLUMN IF NOT EXISTS auction_id BIGINT REFERENCES auction.auction(auction_id),
    ADD COLUMN IF NOT EXISTS is_selected BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS idx_cart_product_auction ON trading.cart_product(auction_id);
COMMIT;
