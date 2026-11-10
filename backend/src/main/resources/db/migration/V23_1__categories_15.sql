-- Migration (S-01, SCRUM-513): thay toàn bộ danh mục cũ bằng 15 danh mục chuẩn (Spec v0.6 mục 3.1, BR-CAT-01).
-- 1. Chèn 15 danh mục ACTIVE theo đúng thứ tự spec (category_id tăng dần theo thứ tự này).
-- 2. Chuyển catalog.product.category_id sang danh mục mới theo bảng ánh xạ tên cũ -> tên mới.
-- 3. Dừng với lỗi nếu còn sản phẩm chưa ánh xạ hoặc còn bảng khác trỏ tới danh mục cũ.
-- 4. Xoá hẳn danh mục cũ (quyết định BA 10/11).
-- Dùng cột status có sẵn, không thêm cột active. UNIQUE tên danh mục do V27 (S-14) thêm.
--
-- !!! BẢNG ÁNH XẠ PHẢI ĐƯỢC BA DUYỆT TRƯỚC KHI MERGE. Ánh xạ sai thì sản phẩm nằm sai danh mục, không khôi phục được.
-- !!! Sao lưu DB trước khi chạy: pg_dump -Fc -n catalog -f catalog_before_v23_1.dump Nexus

CREATE TEMP TABLE v23_1_new_category (
    sort_order     INT PRIMARY KEY,
    category_name  VARCHAR(150) NOT NULL
) ON COMMIT DROP;

INSERT INTO v23_1_new_category (sort_order, category_name)
VALUES
    (1,  'Đồng hồ'),
    (2,  'Túi xách hàng hiệu'),
    (3,  'Trang sức & đá quý'),
    (4,  'Sneakers'),
    (5,  'Trading Card'),
    (6,  'Figure & mô hình'),
    (7,  'LEGO sưu tầm'),
    (8,  'Đồ cổ'),
    (9,  'Tranh nghệ thuật'),
    (10, 'Máy ảnh & ống kính'),
    (11, 'Nhạc cụ'),
    (12, 'Điện thoại'),
    (13, 'Laptop'),
    (14, 'Nước hoa cao cấp'),
    (15, 'Xe sưu tầm');

-- Ánh xạ tên danh mục cũ (so sánh không phân biệt hoa thường, bỏ khoảng trắng đầu/cuối) -> tên danh mục mới.
-- Gồm tên trong seed data/seed_data_all_tables.sql và tên đang có trên DB dev.
CREATE TEMP TABLE v23_1_category_mapping (
    old_name  VARCHAR(150) PRIMARY KEY,
    new_name  VARCHAR(150) NOT NULL
) ON COMMIT DROP;

INSERT INTO v23_1_category_mapping (old_name, new_name)
VALUES
    ('haute horlogerie',            'Đồng hồ'),
    ('haute horologerie',           'Đồng hồ'),
    ('high jewelry',                'Trang sức & đá quý'),
    ('fine art & sculpture',        'Tranh nghệ thuật'),
    ('post-war & contemporary art', 'Tranh nghệ thuật'),
    ('rare automobilia',            'Xe sưu tầm'),
    ('rare luxury goods',           'Túi xách hàng hiệu'),
    ('imperial ceramics',           'Đồ cổ'),
    ('historical manuscripts',      'Đồ cổ');

-- Ánh xạ phải trỏ tới đúng tên trong danh sách 15 (bắt lỗi gõ sai trong bảng ánh xạ).
DO $$
DECLARE
    v_bad TEXT;
BEGIN
    SELECT string_agg(m.new_name, ', ') INTO v_bad
    FROM v23_1_category_mapping m
    WHERE NOT EXISTS (SELECT 1 FROM v23_1_new_category n WHERE n.category_name = m.new_name);
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'V23_1: bảng ánh xạ trỏ tới danh mục không nằm trong 15 danh mục chuẩn: %', v_bad;
    END IF;
END $$;

CREATE TEMP TABLE v23_1_old_category ON COMMIT DROP AS
SELECT category_id, category_name FROM catalog.category;

INSERT INTO catalog.category (category_name, description, status)
SELECT category_name, NULL, 'ACTIVE'
FROM v23_1_new_category
ORDER BY sort_order;

-- Danh mục cũ có sản phẩm nhưng không có trong bảng ánh xạ => dừng, không chuyển gì cả.
DO $$
DECLARE
    v_unmapped TEXT;
BEGIN
    SELECT string_agg(format('%s (id=%s, %s sản phẩm)', o.category_name, o.category_id, cnt.n), '; ')
    INTO v_unmapped
    FROM v23_1_old_category o
    JOIN (SELECT category_id, count(*) AS n FROM catalog.product GROUP BY category_id) cnt
      ON cnt.category_id = o.category_id
    WHERE NOT EXISTS (
        SELECT 1 FROM v23_1_category_mapping m WHERE m.old_name = lower(btrim(o.category_name)));
    IF v_unmapped IS NOT NULL THEN
        RAISE EXCEPTION 'V23_1: còn sản phẩm thuộc danh mục cũ chưa ánh xạ: %. Bổ sung bảng ánh xạ (BA duyệt) rồi chạy lại.', v_unmapped;
    END IF;
END $$;

UPDATE catalog.product p
SET category_id = nc.category_id
FROM v23_1_old_category o
JOIN v23_1_category_mapping m ON m.old_name = lower(btrim(o.category_name))
JOIN catalog.category nc
  ON nc.category_name = m.new_name
 AND nc.category_id NOT IN (SELECT category_id FROM v23_1_old_category)
WHERE p.category_id = o.category_id;

-- Kiểm tra lại sau khi chuyển: không sản phẩm nào còn trỏ tới danh mục cũ.
DO $$
DECLARE
    v_left BIGINT;
BEGIN
    SELECT count(*) INTO v_left
    FROM catalog.product
    WHERE category_id IN (SELECT category_id FROM v23_1_old_category);
    IF v_left > 0 THEN
        RAISE EXCEPTION 'V23_1: còn % sản phẩm trỏ tới danh mục cũ sau khi ánh xạ', v_left;
    END IF;
END $$;

-- Mọi bảng khác có khoá ngoại tới catalog.category (kho, phiên đấu giá, ... nếu có) cũng không được còn tham chiếu danh mục cũ.
DO $$
DECLARE
    fk RECORD;
    v_left BIGINT;
BEGIN
    FOR fk IN
        SELECT c.conrelid::regclass AS tbl, a.attname AS col
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
        WHERE c.contype = 'f'
          AND c.confrelid = 'catalog.category'::regclass
          AND c.conrelid <> 'catalog.product'::regclass
    LOOP
        EXECUTE format('SELECT count(*) FROM %s WHERE %I IN (SELECT category_id FROM v23_1_old_category)', fk.tbl, fk.col)
            INTO v_left;
        IF v_left > 0 THEN
            RAISE EXCEPTION 'V23_1: bảng % (cột %) còn % dòng trỏ tới danh mục cũ, chưa có ánh xạ cho bảng này', fk.tbl, fk.col, v_left;
        END IF;
    END LOOP;
END $$;

DELETE FROM catalog.category
WHERE category_id IN (SELECT category_id FROM v23_1_old_category);

DO $$
DECLARE
    v_total BIGINT;
BEGIN
    SELECT count(*) INTO v_total FROM catalog.category;
    IF v_total <> 15 THEN
        RAISE EXCEPTION 'V23_1: sau migration phải còn đúng 15 danh mục, hiện có %', v_total;
    END IF;
END $$;
