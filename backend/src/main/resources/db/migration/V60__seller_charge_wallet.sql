-- Phí gửi trả Seller chịu (chốt 26/11/2026): trừ thẳng vào Ví Luna Cyana nếu đủ số dư, không đủ mới trừ vào khoản giải ngân sau.
-- settled_wallet_tx_id: giao dịch ví đã thu khoản này (null khi thu qua khoản giải ngân settled_payout_id).
ALTER TABLE commerce.seller_charge ADD COLUMN IF NOT EXISTS settled_wallet_tx_id bigint;
