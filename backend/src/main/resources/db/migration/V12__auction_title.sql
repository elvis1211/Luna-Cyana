-- Migration: Thêm cột title cho phiên đấu giá
ALTER TABLE auction.auction
    ADD COLUMN IF NOT EXISTS title VARCHAR(255);
