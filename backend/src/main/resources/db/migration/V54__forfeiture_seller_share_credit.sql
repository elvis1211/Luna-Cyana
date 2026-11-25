-- Đặc tả v0.8 (mục 6, AT-15): Winner bùng thì tịch thu 100% cọc, 70% về Seller, 30% nền tảng.
-- Trước V54 hệ thống chỉ ghi sổ phần 70% (deposit_forfeiture_entry SELLER) mà không cộng vào ví Seller.
-- Cộng bù cho các vụ đã tịch thu; vụ nào đã có bút toán FORFEIT_SHARE thì bỏ qua (chạy lại không cộng hai lần).
INSERT INTO commerce.wallet (user_id, balance, held_balance)
SELECT DISTINCT e.beneficiary_user_id, 0, 0
FROM commerce.deposit_forfeiture_entry e
WHERE e.beneficiary = 'SELLER' AND e.amount > 0
ON CONFLICT (user_id) DO NOTHING;

WITH due AS (
    SELECT e.auction_id, w.wallet_id, e.amount
    FROM commerce.deposit_forfeiture_entry e
    JOIN commerce.wallet w ON w.user_id = e.beneficiary_user_id
    WHERE e.beneficiary = 'SELLER' AND e.amount > 0
      AND NOT EXISTS (SELECT 1 FROM commerce.wallet_transaction t
                      WHERE t.wallet_id = w.wallet_id AND t.auction_id = e.auction_id AND t.transaction_type = 'FORFEIT_SHARE')
), credited AS (
    INSERT INTO commerce.wallet_transaction (wallet_id, transaction_type, amount, status, auction_id)
    SELECT wallet_id, 'FORFEIT_SHARE', amount, 'SUCCESS', auction_id FROM due
    RETURNING wallet_id, amount
)
UPDATE commerce.wallet w SET balance = w.balance + c.total
FROM (SELECT wallet_id, sum(amount) AS total FROM credited GROUP BY wallet_id) c
WHERE w.wallet_id = c.wallet_id;
