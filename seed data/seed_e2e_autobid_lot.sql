-- =====================================================================
-- LÔ ĐẤU GIÁ MỚI cho test e2e tests/auction-autobid.e2e.ts (mỗi lần chạy test tạo 1 lô riêng).
--   Người bán: seller@gmail.com · ACTIVE ngay, kết thúc sau 3 ngày, chưa có bid.
--   Giá khởi điểm 1.000.000 đ, bước giá 50.000 đ (5%), cọc 10% = 100.000 đ, không có Mua ngay.
-- CÁCH CHẠY (test tự chạy, truyền tên lô qua biến lot_name):
--   psql -U postgres -d Nexus -v ON_ERROR_STOP=1 -v lot_name="E2E Đồng hồ 123" -f "seed data/seed_e2e_autobid_lot.sql"
-- Chỉ dùng ở DB phát triển/QA.
-- =====================================================================

WITH p AS (
    INSERT INTO catalog.product (category_id, product_name, description, price, status, review_status, sales_channel)
    SELECT min(category_id), :'lot_name', 'Lô test e2e: 3 buyer đặt giá và đấu bằng auto-bid.', 1000000, 'ACTIVE', 'APPROVED', 'CONSIGNMENT'
    FROM catalog.category WHERE status = 'ACTIVE'
    RETURNING product_id
), img AS (
    INSERT INTO catalog.product_image (product_id, image_url, is_primary, display_order)
    SELECT product_id, '/images/2.png', TRUE, 0 FROM p
), inv AS (
    INSERT INTO catalog.inventory (user_id, warehouse_id, product_id, sku, total_quantity)
    SELECT (SELECT user_id FROM identity.users WHERE user_mail = 'seller@gmail.com'),
           (SELECT min(warehouse_id) FROM catalog.warehouse),
           product_id, 'E2E-AB-' || product_id, 1
    FROM p
)
INSERT INTO auction.auction (product_id, start_time, end_time, start_price, bid_increment, bid_increment_percent,
                             reserve_price, status, extended_bidding, submitted_at)
SELECT product_id, now() - interval '5 minutes', now() + interval '3 days', 1000000, 50000, 5,
       1000000, 'ACTIVE', FALSE, now()
FROM p
RETURNING auction_id;
