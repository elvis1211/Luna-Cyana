-- Sổ địa chỉ buyer: đúng 1 địa chỉ mặc định ACTIVE mỗi user.

-- 1) Giữ lại địa chỉ đã lưu theo từng lần checkout cho user chưa có địa chỉ ACTIVE nào.
INSERT INTO identity.user_address
    (user_id, receiver_name, receiver_phone, province, district, ward, street_detail, address_type, is_default, status)
SELECT c.user_id,
       left(c.address->>'name', 150), left(c.address->>'phone', 20), left(c.address->>'city', 100),
       left(coalesce(c.address->>'district', ''), 100), left(coalesce(c.address->>'ward', ''), 100),
       left(c.address->>'street', 255), 'HOME', TRUE, 'ACTIVE'
FROM commerce.checkout_address c
WHERE coalesce(c.address->>'name', '') <> '' AND coalesce(c.address->>'phone', '') <> ''
  AND coalesce(c.address->>'city', '') <> '' AND coalesce(c.address->>'street', '') <> ''
  AND NOT EXISTS (SELECT 1 FROM identity.user_address a WHERE a.user_id = c.user_id AND a.status = 'ACTIVE');

-- 2) Nhiều mặc định ACTIVE -> chỉ giữ địa chỉ mới nhất.
UPDATE identity.user_address a SET is_default = FALSE
WHERE a.status = 'ACTIVE' AND a.is_default
  AND a.address_id <> (SELECT max(b.address_id) FROM identity.user_address b
                       WHERE b.user_id = a.user_id AND b.status = 'ACTIVE' AND b.is_default);

-- 3) Có địa chỉ ACTIVE nhưng chưa có mặc định -> địa chỉ mới nhất thành mặc định.
UPDATE identity.user_address a SET is_default = TRUE
WHERE a.status = 'ACTIVE'
  AND a.address_id = (SELECT max(b.address_id) FROM identity.user_address b WHERE b.user_id = a.user_id AND b.status = 'ACTIVE')
  AND NOT EXISTS (SELECT 1 FROM identity.user_address d WHERE d.user_id = a.user_id AND d.status = 'ACTIVE' AND d.is_default);

-- 4) Ràng buộc ở tầng DB.
CREATE UNIQUE INDEX ux_user_address_one_default ON identity.user_address (user_id) WHERE is_default AND status = 'ACTIVE';

-- commerce.checkout_address không còn được code đọc/ghi; giữ bảng để không mất dữ liệu cũ.
