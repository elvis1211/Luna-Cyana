-- This category is for scale models only. Historical real vehicle listings and
-- their original photographs/prices/measurements remain intact, but are unlisted.
-- Use names instead of a hard-coded category id across installations.
UPDATE catalog.category
SET category_name = 'Mô hình xe',
    description = 'Mô hình ô tô, xe máy thu nhỏ để trưng bày; ghi rõ tỉ lệ. Không nhận xe thật. Khối lượng đóng gói tính bằng gam (g), kích thước bằng cm; tối đa 50.000 g và 200 cm mỗi chiều.'
WHERE category_name IN ('Xe sưu tầm', 'Xe sưu tập');

-- A rename is not evidence that an existing vehicle is a model. Require an
-- explicit model title before retaining an existing listing in the new scope.
UPDATE catalog.product p
SET status = 'INACTIVE'
FROM catalog.category c
WHERE p.category_id = c.category_id AND c.category_name = 'Mô hình xe'
  AND p.status = 'ACTIVE'
  AND lower(p.product_name) !~ '(mô hình|scale model|model car|model motorcycle|die.?cast|miniature)';

-- Model manufacturers, not full-size car marques; existing product metadata is
-- unchanged. Sellers may still select Other for a manufacturer outside the list.
DELETE FROM catalog.category_brand b USING catalog.category c
WHERE b.category_id = c.category_id AND c.category_name = 'Mô hình xe';
INSERT INTO catalog.category_brand (category_id, brand_name, display_order)
SELECT c.category_id, v.brand_name, v.display_order
FROM catalog.category c CROSS JOIN (VALUES
    ('AUTOart', 1), ('Maisto', 2), ('Bburago', 3), ('MINICHAMPS', 4), ('Tomica', 5)
) v(brand_name, display_order)
WHERE c.category_name = 'Mô hình xe';
