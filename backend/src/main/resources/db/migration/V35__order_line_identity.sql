-- Keep order history independent of active reservations. Failed VNPay attempts release
-- auction_settlement rows; their order lines must retain the original auction/source.
ALTER TABLE trading.order_product
    ADD COLUMN auction_id BIGINT REFERENCES auction.auction(auction_id),
    ADD COLUMN source_type VARCHAR(20),
    ADD CONSTRAINT chk_order_line_source CHECK (source_type IN ('AUCTION','BUY_NOW','DIRECT_SALE'));

UPDATE trading.order_product op SET auction_id = s.auction_id
FROM commerce.auction_settlement s
WHERE s.order_id = op.order_id AND s.product_id = op.product_id;

-- Compare text rather than casting untrusted legacy JSON to bigint.
UPDATE trading.order_product op SET auction_id = a.auction_id
FROM auction.auction a
WHERE op.auction_id IS NULL AND a.product_id = op.product_id
  AND op.product_snapshot->>'lot_number' = a.auction_id::text;

UPDATE trading.order_product op SET auction_id = a.auction_id
FROM commerce.orders o, commerce.checkout_session c,
     LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.snapshot->'items') = 'array'
         THEN c.snapshot->'items' ELSE '[]'::jsonb END) item,
     auction.auction a
WHERE op.auction_id IS NULL AND o.order_id = op.order_id AND c.checkout_id = o.checkout_id
  AND a.product_id = op.product_id AND item->>'lot_number' = a.auction_id::text;

UPDATE trading.order_product op SET source_type =
    CASE WHEN a.closed_by_buy_now THEN 'BUY_NOW' ELSE 'AUCTION' END
FROM auction.auction a WHERE a.auction_id = op.auction_id;

-- A missing historical association is unknown, not proof of a direct sale.
-- Known direct-sale orders can still be identified from their header.
UPDATE trading.order_product op SET source_type = o.source_type
FROM commerce.orders o WHERE o.order_id = op.order_id AND op.source_type IS NULL;

CREATE INDEX idx_order_line_auction ON trading.order_product(auction_id) WHERE auction_id IS NOT NULL;
