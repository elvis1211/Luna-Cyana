-- Phân biệt phiên Premium (hàng đã gửi về kho Luna Cyana, đã kiểm tra) với phiên Online (Seller tự giữ hàng)
-- ngay trên phiên đấu giá để trang người mua hiện nổi bật và lọc được. Điền khi xếp phiên; phiên cũ điền bù
-- theo hồ sơ ký gửi mới nhất của sản phẩm. Phiên không qua ký gửi (dữ liệu cũ) để trống = Online.
ALTER TABLE auction.auction ADD COLUMN IF NOT EXISTS service_type varchar(10)
    CHECK (service_type IS NULL OR service_type IN ('ONLINE', 'PREMIUM'));

UPDATE auction.auction a SET service_type = c.service_type
FROM (SELECT DISTINCT ON (product_id) product_id, service_type
      FROM ops.consignment ORDER BY product_id, consignment_id DESC) c
WHERE c.product_id = a.product_id AND a.service_type IS NULL;
