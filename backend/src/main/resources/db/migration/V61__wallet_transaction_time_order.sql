-- Lịch sử Ví Luna Cyana cho Seller (26/11/2026): giao dịch ví cần thời điểm và đơn liên quan để hiển thị.
-- Giao dịch cũ không có thời điểm thật: để null (giao diện hiện "—"), chỉ giao dịch mới mặc định now().
ALTER TABLE commerce.wallet_transaction ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE commerce.wallet_transaction ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE commerce.wallet_transaction ADD COLUMN IF NOT EXISTS order_id bigint;

-- Nạp tiền: lấy theo lần nạp
UPDATE commerce.wallet_transaction t SET created_at = coalesce(w.paid_at, w.created_at)
FROM commerce.wallet_topup w
WHERE t.topup_reference = w.reference AND t.created_at IS NULL;

-- Phí gửi trả đã trừ ví: lấy theo khoản phải thu
UPDATE commerce.wallet_transaction t SET created_at = c.settled_at, order_id = c.order_id
FROM commerce.seller_charge c
WHERE c.settled_wallet_tx_id = t.transaction_id AND t.created_at IS NULL;

-- Giải ngân: ghép với khoản payout cùng ví, cùng số tiền (chỉ khi ghép được đúng một khoản)
UPDATE commerce.wallet_transaction t SET created_at = p.released_at, order_id = p.order_id
FROM commerce.payout p JOIN commerce.wallet w ON w.user_id = p.seller_id
WHERE t.transaction_type = 'PAYOUT' AND t.wallet_id = w.wallet_id AND t.amount = p.net_amount AND p.status = 'RELEASED'
  AND t.created_at IS NULL
  AND (SELECT count(*) FROM commerce.payout p2 WHERE p2.seller_id = p.seller_id AND p2.status = 'RELEASED' AND p2.net_amount = t.amount) = 1;
