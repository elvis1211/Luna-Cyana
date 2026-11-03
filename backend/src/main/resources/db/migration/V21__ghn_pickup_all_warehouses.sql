-- GHN pickup address for the remaining vaults. Names are taken verbatim from GHN master-data.
UPDATE catalog.warehouse w
SET ghn_province = v.province, ghn_district = v.district, ghn_ward = v.ward, contact_phone = coalesce(w.contact_phone, '0900000000')
FROM (VALUES
    ('Nexus Vault Hà Nội',    'Hà Nội',    'Quận Hoàn Kiếm', 'Phường Tràng Tiền'),
    ('Nexus Vault Đà Nẵng',   'Đà Nẵng',   'Quận Hải Châu',  'Phường Hải Châu I'),
    ('Nexus Vault Cần Thơ',   'Cần Thơ',   'Quận Ninh Kiều', 'Phường Tân An'),
    ('Nexus Vault Hải Phòng', 'Hải Phòng', 'Quận Ngô Quyền', 'Phường Lạch Tray')
) AS v(name, province, district, ward)
WHERE w.warehouse_name = v.name AND w.ghn_province IS NULL;

-- Inventory is reserved only when an order is placed (CheckoutRepository.orderItem).
-- Seed data reserved every auction lot up front, which made those lots unshippable and unpayable.
UPDATE catalog.inventory i SET reserved_quantity = 0
WHERE i.reserved_quantity > 0
  AND NOT EXISTS (SELECT 1 FROM trading.order_product op WHERE op.inventory_id = i.inventory_id);
