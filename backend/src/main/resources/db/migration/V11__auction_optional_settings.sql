-- Migration: Lưu các tuỳ chọn phiên đấu giá (reserve price, extended bidding, custom auction description)
ALTER TABLE auction.auction
    ADD COLUMN IF NOT EXISTS reserve_price    NUMERIC(18,2),
    ADD COLUMN IF NOT EXISTS extended_bidding BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS description       TEXT;
