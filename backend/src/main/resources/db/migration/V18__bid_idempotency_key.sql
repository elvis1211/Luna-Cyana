-- Migration: khoá chống gửi trùng khi đặt giá (header Idempotency-Key). Bid do auto-bid đặt không có khoá.

ALTER TABLE trading.bid
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100);

CREATE UNIQUE INDEX IF NOT EXISTS uq_bid_idempotency
    ON trading.bid(user_id, auction_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
