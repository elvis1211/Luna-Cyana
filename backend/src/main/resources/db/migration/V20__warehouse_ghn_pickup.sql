-- GHN pickup details live on the warehouse so new warehouses work without editing application yml.
-- Names must match GHN master-data (province / district / ward).
ALTER TABLE catalog.warehouse
    ADD COLUMN ghn_province VARCHAR(100),
    ADD COLUMN ghn_district VARCHAR(100),
    ADD COLUMN ghn_ward VARCHAR(100),
    ADD COLUMN contact_phone VARCHAR(20);

UPDATE catalog.warehouse
SET ghn_province = 'Hồ Chí Minh', ghn_district = 'Quận 1', ghn_ward = 'Phường Bến Nghé', contact_phone = '0900000000'
WHERE warehouse_id = 1;
