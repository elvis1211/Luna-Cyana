-- ORD-03 (QA 27/11/2026): một khoản nợ ship (Buyer từ chối nhận COD) chỉ được thu MỘT lần.
-- Khi một đơn cộng nợ vào tổng, khoản nợ được giữ chỗ cho đúng đơn đó (reserved_order_id); đơn khác không cộng lại khoản này.
-- Chỉ đơn giữ chỗ mới tất toán khoản nợ. Đơn giữ chỗ bị huỷ / hết hạn / thất bại / giao thất bại thì khoản nợ được dùng lại.
ALTER TABLE commerce.buyer_debt ADD COLUMN IF NOT EXISTS reserved_order_id bigint REFERENCES commerce.orders (order_id);

-- Bù dữ liệu: khoản nợ còn mở được giữ cho đơn còn hiệu lực sớm nhất đã cộng nợ sau khi nợ phát sinh
UPDATE commerce.buyer_debt d SET reserved_order_id = (
    SELECT o.order_id FROM commerce.orders o
    WHERE o.user_id = d.buyer_id AND o.debt_collected > 0 AND o.order_time >= d.created_at
      AND o.order_status NOT IN ('CANCELLED', 'EXPIRED', 'FAILED', 'RETURNING', 'RETURNED')
    ORDER BY o.order_time, o.order_id LIMIT 1)
WHERE d.status = 'OPEN' AND d.reserved_order_id IS NULL;
