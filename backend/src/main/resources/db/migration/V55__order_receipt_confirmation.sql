-- Buyer xác nhận đã nhận hàng sớm (chốt ngày 25/11/2026): đơn DELIVERED -> COMPLETED ngay, Buyer bỏ quyền Return,
-- payout đủ điều kiện và +2 điểm uy tín được xét ngay thay vì chờ hết 7 ngày kể từ lúc giao.
-- Không xác nhận thì hệ thống vẫn tự hoàn tất sau 7 ngày như cũ (cột này để trống).
ALTER TABLE commerce.orders ADD COLUMN IF NOT EXISTS receipt_confirmed_at timestamptz;
