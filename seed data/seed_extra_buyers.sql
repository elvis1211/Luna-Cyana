-- =====================================================================
-- SEED BỔ SUNG: 2 tài khoản BUYER để test (đặt giá cạnh tranh, nhiều người mua).
--   buyer3@gmail.com / Abc@1234  — Nguyễn Minh Anh
--   buyer4@gmail.com / Abc@1234  — Trần Thu Hà
-- Mỗi tài khoản: đã xác thực, profile, rating, 1 địa chỉ mặc định, ví 1.000.000.000 đ (nạp TOPUP).
-- CÁCH CHẠY: sau Flyway và seed_data_all_tables.sql (cần role BUYER).
--   psql -U postgres -d Nexus -v ON_ERROR_STOP=1 -f "seed data/seed_extra_buyers.sql"
-- Chạy lại được: không tạo trùng tài khoản/địa chỉ, không nạp tiền hai lần.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

BEGIN;

INSERT INTO identity.users (user_name, password, user_mail, rating, is_verified, is_locked)
VALUES
    ('buyer3', crypt('Abc@1234', gen_salt('bf', 10)), 'buyer3@gmail.com', 0, TRUE, FALSE),
    ('buyer4', crypt('Abc@1234', gen_salt('bf', 10)), 'buyer4@gmail.com', 0, TRUE, FALSE)
ON CONFLICT (user_mail) DO NOTHING;

INSERT INTO identity.role_user (role_id, user_id)
SELECT r.role_id, u.user_id
FROM identity.role r
JOIN identity.users u ON u.user_mail IN ('buyer3@gmail.com', 'buyer4@gmail.com')
WHERE r.role_name = 'BUYER'
ON CONFLICT DO NOTHING;

INSERT INTO identity.profile (user_id, full_name, gender, phone_number)
SELECT u.user_id, v.full_name, NULL, v.phone
FROM identity.users u
JOIN (VALUES
    ('buyer3@gmail.com', 'Nguyễn Minh Anh', '0900000004'),
    ('buyer4@gmail.com', 'Trần Thu Hà',     '0900000005')
) AS v(mail, full_name, phone) ON v.mail = u.user_mail
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO identity.user_rating (user_id, avg_score, review_count)
SELECT user_id, 0, 0
FROM identity.users
WHERE user_mail IN ('buyer3@gmail.com', 'buyer4@gmail.com')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO identity.user_address
    (user_id, receiver_name, receiver_phone, province, district, ward,
     street_detail, address_type, is_default, status)
SELECT u.user_id, v.full_name, v.phone, v.province, v.district, v.ward, v.street, 'HOME', TRUE, 'ACTIVE'
FROM identity.users u
JOIN (VALUES
    ('buyer3@gmail.com', 'Nguyễn Minh Anh', '0900000004', 'TP. Hồ Chí Minh', 'Quận 3',  'Võ Thị Sáu', '45 Pasteur'),
    ('buyer4@gmail.com', 'Trần Thu Hà',     '0900000005', 'Hà Nội',          'Hoàn Kiếm', 'Hàng Trống', '8 Lý Thái Tổ')
) AS v(mail, full_name, phone, province, district, ward, street) ON v.mail = u.user_mail
WHERE NOT EXISTS (
    SELECT 1 FROM identity.user_address a
    WHERE a.user_id = u.user_id AND a.address_type = 'HOME' AND a.is_default = TRUE
);

-- Ví 1 tỷ: chỉ nạp phần còn thiếu, kèm giao dịch TOPUP để lịch sử ví khớp số dư.
DO $wallet$
DECLARE
    uid    bigint;
    wid    bigint;
    credit numeric;
BEGIN
    FOR uid IN SELECT user_id FROM identity.users WHERE user_mail IN ('buyer3@gmail.com', 'buyer4@gmail.com') LOOP
        INSERT INTO commerce.wallet (user_id, balance, held_balance) VALUES (uid, 0, 0)
        ON CONFLICT (user_id) DO NOTHING;
        SELECT wallet_id, greatest(0, 1000000000 - balance) INTO wid, credit
        FROM commerce.wallet WHERE user_id = uid FOR UPDATE;
        IF credit > 0 THEN
            UPDATE commerce.wallet SET balance = balance + credit WHERE wallet_id = wid;
            INSERT INTO commerce.wallet_transaction (wallet_id, transaction_type, amount, status)
            VALUES (wid, 'TOPUP', credit, 'SUCCESS');
        END IF;
    END LOOP;
END
$wallet$;

COMMIT;
