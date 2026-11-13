-- Migration (S-04b): Seller nộp sản phẩm lên duyệt.
-- Quy tắc nộp: "có số seri thì số lượng bằng 1" cần nơi lưu số seri. Chỉ thêm cột, không sửa V1-V26.
ALTER TABLE catalog.product
    ADD COLUMN serial_number VARCHAR(100);
