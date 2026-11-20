-- S-27: Mua ngay (BID-08, BID-09, BID-10). Ghi lại phiên chốt bằng Mua ngay và Idempotency-Key của Buyer,
-- để gửi lại cùng key trả đúng kết quả cũ thay vì báo phiên đã đóng. Không backfill: phiên cũ đều chốt theo giờ.
-- V32 trên main thuộc SCRUM-549; không đổi checksum của migration đã merge đó.
ALTER TABLE auction.auction
    ADD COLUMN IF NOT EXISTS closed_by_buy_now       BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS buy_now_idempotency_key VARCHAR(100),
    ADD COLUMN buy_now_deposit_applied NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (buy_now_deposit_applied >= 0);
