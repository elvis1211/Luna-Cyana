-- Phiên đã có đơn thanh toán xong nhưng settlement_status chưa từng được ghi (trước V51 chỉ ghi NOT_COMPLETED khi tịch thu cọc):
-- đánh dấu COMPLETED để Seller (Đơn đấu giá) và Staff (tổng kết phiên) thấy "Đã thanh toán".
update auction.auction a set settlement_status = 'COMPLETED'
from commerce.auction_settlement s
join commerce.orders o on o.order_id = s.order_id
where s.auction_id = a.auction_id
  and a.settlement_status is null
  and o.payment_status = 'PAID';
