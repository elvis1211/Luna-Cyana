-- =====================================================================
-- SEED DEV (tuỳ chọn) — dữ liệu tối thiểu để thử API inventory của seller
-- POST /api/v1/product/create_product cần: 1 category ACTIVE và 1 warehouse.
-- Chạy được nhiều lần (không tạo trùng theo tên). KHÔNG dùng cho production.
-- =====================================================================

INSERT INTO catalog.category (category_name, description, status)
SELECT v.name, v.descr, 'ACTIVE'
FROM (VALUES
    ('Haute Horologerie',      'Luxury watches'),
    ('Fine Art & Sculpture',   'Paintings and sculptures'),
    ('High Jewelry',           'Fine jewelry and gemstones'),
    ('Post-War Art',           'Post-war and contemporary art'),
    ('Rare Automobilia',       'Collectible automobilia'),
    ('Historical Manuscripts', 'Manuscripts and rare books'),
    ('Impressionist Art',      'Impressionist works')
) AS v(name, descr)
WHERE NOT EXISTS (SELECT 1 FROM catalog.category c WHERE c.category_name = v.name);

INSERT INTO catalog.warehouse (warehouse_name, warehouse_address)
SELECT 'Nexus Main Vault', '1 Nexus Street, Ho Chi Minh City'
WHERE NOT EXISTS (SELECT 1 FROM catalog.warehouse w WHERE w.warehouse_name = 'Nexus Main Vault');
