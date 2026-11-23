-- v0.8 mục 6.2: bước giá của phiên lấy từ báo giá Seller đã đồng ý và được lưu dưới dạng % Starting.
-- 4 chữ số thập phân không đủ để tính lại đúng bước giá với Starting lớn (khoảng từ 10 tỷ trở lên), nên tăng lên 10.
ALTER TABLE auction.auction ALTER COLUMN bid_increment_percent TYPE NUMERIC(16,10);
