-- Migration (S-14, SCRUM-519): ràng buộc UNIQUE cho tên danh mục (BR-CAT-01, AC-05).
-- 15 danh mục chuẩn đã được V23_1 (S-01) chèn, chuyển sản phẩm và xoá danh mục cũ; file này KHÔNG xoá danh mục,
-- KHÔNG chuyển sản phẩm, KHÔNG thêm cột active (dùng cột status có sẵn).
-- Sau V29, seed chạy tay (seed data/) dùng ON CONFLICT (category_name) nên chạy lại không tạo trùng.

-- Dừng với thông báo rõ ràng nếu DB đang có tên trùng (khi đó ADD CONSTRAINT sẽ lỗi khó đọc).
DO $$
DECLARE
    v_dup TEXT;
BEGIN
    SELECT string_agg(format('%s (%s dòng)', category_name, n), '; ')
    INTO v_dup
    FROM (SELECT category_name, count(*) AS n
          FROM catalog.category
          GROUP BY category_name
          HAVING count(*) > 1) d;
    IF v_dup IS NOT NULL THEN
        RAISE EXCEPTION 'V29: catalog.category có tên trùng, gộp lại trước khi thêm UNIQUE: %', v_dup;
    END IF;
END $$;

ALTER TABLE catalog.category
    ADD CONSTRAINT uq_category_name UNIQUE (category_name);
