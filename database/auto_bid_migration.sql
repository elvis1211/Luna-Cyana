-- Migration: thêm bảng trading.auto_bid (auto-bid / proxy bidding) cho DATABASE ĐANG CHẠY.
-- Idempotent: chạy lại nhiều lần không lỗi.
--   psql -U postgres -d Nexus -f database/auto_bid_migration.sql
-- (Database tạo mới từ Nexus.sql cũng cần chạy file này một lần.)

CREATE TABLE IF NOT EXISTS trading.auto_bid (
    auto_bid_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES identity.users(user_id),
    auction_id      BIGINT NOT NULL REFERENCES auction.auction(auction_id),
    max_bid_amount  NUMERIC(18,2) NOT NULL CHECK (max_bid_amount > 0),
    bid_increment   NUMERIC(18,2) NOT NULL CHECK (bid_increment > 0),
    -- ACTIVE: đang chạy | LIMIT_EXCEEDED: giá hiện tại đã vượt max | DEACTIVATED: user tắt | ENDED: auction kết thúc
    status          VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
                    CHECK (status IN ('ACTIVE', 'LIMIT_EXCEEDED', 'DEACTIVATED', 'ENDED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, auction_id)             -- mỗi user chỉ có 1 auto-bid trên mỗi auction
);

CREATE INDEX IF NOT EXISTS idx_auto_bid_auction_status ON trading.auto_bid(auction_id, status);
