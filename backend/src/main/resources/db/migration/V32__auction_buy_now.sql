-- S-27: Mua ngay (BID-08, BID-09, BID-10). Ghi lại phiên chốt bằng Mua ngay và Idempotency-Key của Buyer,
-- để gửi lại cùng key trả đúng kết quả cũ thay vì báo phiên đã đóng. Không backfill: phiên cũ đều chốt theo giờ.
-- IF NOT EXISTS: chạy lại an toàn trên DB dev đã thêm cột bằng tay.
ALTER TABLE auction.auction
    ADD COLUMN IF NOT EXISTS closed_by_buy_now       BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS buy_now_idempotency_key VARCHAR(100);
