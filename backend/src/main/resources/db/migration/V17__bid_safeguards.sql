-- Migration: đánh dấu bid do auto-bid đặt và đếm số lần gia hạn anti-sniping của phiên.

ALTER TABLE trading.bid
    ADD COLUMN IF NOT EXISTS is_auto_bid BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE auction.auction
    ADD COLUMN IF NOT EXISTS extension_count INT NOT NULL DEFAULT 0 CHECK (extension_count >= 0);
