-- BR-REP-01: mọi Buyer / Seller bắt đầu 100 điểm uy tín. Trigger trg_role_user_initialize_reputation (V31) tạo điểm khi gán
-- vai trò; tài khoản được gán vai trò trước khi có trigger hoặc qua đường khác có thể chưa có dòng điểm → bổ sung 100 điểm.
INSERT INTO identity.reputation_score (user_id, role, initial_score, score)
SELECT ru.user_id, upper(r.role_name), 100, 100
FROM identity.role_user ru
JOIN identity.role r ON r.role_id = ru.role_id
WHERE upper(r.role_name) IN ('BUYER', 'SELLER')
ON CONFLICT (user_id, role) DO NOTHING;
