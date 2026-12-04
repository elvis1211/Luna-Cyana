-- v0.8 mục 3.1–3.2: "Tình trạng sản phẩm" là textarea nhập tự do (bắt buộc với Kho ký gửi), không còn giới hạn 50 ký tự.
-- Trần 2.000 ký tự, bằng trần của Mô tả, để chặn dữ liệu bất thường.
ALTER TABLE catalog.product ALTER COLUMN product_condition TYPE varchar(2000);
