-- Đồng hồ thanh toán của người thắng (chốt 27/11/2026): sản phẩm thiếu dữ liệu người bán phải bổ sung (số đo đóng gói để
-- tính phí GHN) thì chưa tính giờ thanh toán. Khi dữ liệu đủ, hệ thống bắt đầu tính 24 giờ và báo người mua qua email.
-- awaiting_seller_data: đang chờ người bán bổ sung, không có hạn thanh toán, không tịch thu cọc.
-- payment_clock_at: lúc bắt đầu tính giờ; null với phiên cũ = tính từ end_time như trước.
ALTER TABLE auction.auction ADD COLUMN IF NOT EXISTS awaiting_seller_data boolean NOT NULL DEFAULT false;
ALTER TABLE auction.auction ADD COLUMN IF NOT EXISTS payment_clock_at timestamptz;

-- Phiên đã có người thắng, chưa thanh toán, chưa quá hạn mà sản phẩm còn thiếu số đo: dừng đồng hồ cho tới khi đủ dữ liệu
UPDATE auction.auction a SET awaiting_seller_data = true
FROM catalog.product p
WHERE p.product_id = a.product_id
  AND a.status = 'ENDED' AND a.winner_id IS NOT NULL
  AND a.end_time > now() - interval '24 hours'
  AND (p.shipping_weight_grams IS NULL OR p.shipping_length_cm IS NULL OR p.shipping_width_cm IS NULL OR p.shipping_height_cm IS NULL)
  AND NOT EXISTS (SELECT 1 FROM commerce.deposit_forfeiture f WHERE f.auction_id = a.auction_id)
  AND NOT EXISTS (SELECT 1 FROM trading.order_product op JOIN commerce.orders o USING (order_id)
                  LEFT JOIN commerce.payment pm USING (order_id)
                  WHERE op.product_id = a.product_id
                    AND (pm.status IN ('SUCCESS', 'PENDING') OR o.order_status IN ('PAID', 'PROCESSING', 'SHIPPING', 'SHIPPED', 'DELIVERED', 'COMPLETED')));
