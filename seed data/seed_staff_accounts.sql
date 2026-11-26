-- =====================================================================
-- SEED: tài khoản STAFF cho mọi nhóm quyền (+ 1 tài khoản có đủ 5 nhóm). Mật khẩu tất cả: Abc@1234
-- Email trùng với mock (frontend/src/services/mock-api/authMock.ts) để mock và DB thật dùng chung tài khoản.
--   staff@gmail.com      REVIEW      Kiểm duyệt sản phẩm seller gửi
--   ops@gmail.com        OPERATIONS  Nhập kho / xuất kho
--   auction@gmail.com    AUCTION     Định giá ký gửi, thiết lập & duyệt phiên đấu giá
--   finance@gmail.com    FINANCE     Duyệt payout, báo cáo doanh thu
--   support@gmail.com    SUPPORT     Hỗ trợ khách hàng (chỉ xem)
--   staff.all@gmail.com  cả 5 nhóm   Tiện test mọi màn hình staff bằng 1 tài khoản
-- Đăng nhập ở cổng nội bộ: /noi-bo/dang-nhap
-- Giống cách Admin tạo staff (UserAccountService): users (đã xác thực) + role STAFF + profile + staff_group_member.
-- CÁCH CHẠY: sau Flyway và seed_data_all_tables.sql (cần admin@gmail.com).
--   psql -U postgres -d Nexus -v ON_ERROR_STOP=1 -f "seed data/seed_staff_accounts.sql"
-- Chạy lại được: không tạo trùng; đặt lại mật khẩu Abc@1234 và mở khoá.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

BEGIN;

CREATE TEMP TABLE seed_staff (mail text, uname text, full_name text, phone text, groups text[]) ON COMMIT DROP;
INSERT INTO seed_staff VALUES
    ('staff@gmail.com',     'staff_demo',    'Trần Nhật Minh', '0910000001', ARRAY['REVIEW']),
    ('ops@gmail.com',       'ops_demo',      'Hoàng Nam',      '0910000002', ARRAY['OPERATIONS']),
    ('auction@gmail.com',   'auction_demo',  'Lê Hoàng Sơn',   '0910000003', ARRAY['AUCTION']),
    ('finance@gmail.com',   'finance_demo',  'Mai Linh',       '0910000004', ARRAY['FINANCE']),
    ('support@gmail.com',   'support_demo',  'Minh Trang',     '0910000005', ARRAY['SUPPORT']),
    ('staff.all@gmail.com', 'staff_all_demo','Nguyễn Toàn Năng','0910000006', ARRAY['REVIEW','OPERATIONS','AUCTION','FINANCE','SUPPORT']);

INSERT INTO identity.users (user_name, password, user_mail, rating, is_verified, is_locked)
SELECT uname, crypt('Abc@1234', gen_salt('bf', 10)), mail, 0, TRUE, FALSE FROM seed_staff
ON CONFLICT (user_mail) DO UPDATE
SET password = EXCLUDED.password, is_verified = TRUE, is_locked = FALSE;

INSERT INTO identity.role_user (role_id, user_id)
SELECT r.role_id, u.user_id
FROM seed_staff s JOIN identity.users u ON u.user_mail = s.mail
JOIN identity.role r ON r.role_name = 'STAFF'
ON CONFLICT DO NOTHING;

INSERT INTO identity.profile (user_id, full_name, gender, phone_number)
SELECT u.user_id, s.full_name, NULL, s.phone
FROM seed_staff s JOIN identity.users u ON u.user_mail = s.mail
ON CONFLICT (user_id) DO UPDATE SET full_name = EXCLUDED.full_name;

INSERT INTO identity.user_rating (user_id, avg_score, review_count)
SELECT u.user_id, 0, 0 FROM seed_staff s JOIN identity.users u ON u.user_mail = s.mail
ON CONFLICT (user_id) DO NOTHING;

-- Nhóm quyền: đặt đúng danh sách trong bảng trên (xoá nhóm thừa nếu có)
DELETE FROM identity.staff_group_member m
USING seed_staff s, identity.users u
WHERE u.user_mail = s.mail AND m.user_id = u.user_id AND NOT (m.group_code = ANY (s.groups));

INSERT INTO identity.staff_group_member (user_id, group_code, assigned_by)
SELECT u.user_id, g, (SELECT user_id FROM identity.users WHERE user_mail = 'admin@gmail.com')
FROM seed_staff s JOIN identity.users u ON u.user_mail = s.mail
CROSS JOIN LATERAL unnest(s.groups) AS g
ON CONFLICT DO NOTHING;

COMMIT;
