-- Migration: lưu kết quả chốt phiên đấu giá (người thắng, giá búa, thời điểm chốt) cho DATABASE ĐANG CHẠY.
-- Idempotent: chạy lại nhiều lần không lỗi.
--   psql -U postgres -d Nexus -f database/auction_close_migration.sql

ALTER TABLE auction.auction
    ADD COLUMN IF NOT EXISTS winner_id     BIGINT REFERENCES identity.users(user_id),
    ADD COLUMN IF NOT EXISTS hammer_price  NUMERIC(18,2),
    ADD COLUMN IF NOT EXISTS closed_at     TIMESTAMPTZ;

-- winner_id / hammer_price chỉ có khi status = 'ENDED' và phiên có ít nhất 1 bid hợp lệ.
CREATE INDEX IF NOT EXISTS idx_auction_winner ON auction.auction(winner_id);
