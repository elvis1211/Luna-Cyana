-- Trả hàng (chốt 26/11/2026): khi CSKH chấp thuận, hệ thống tạo vận đơn hoàn GHN để Buyer chỉ việc đóng gói, giao bưu tá.
-- Hàng Mua trên sàn về người bán (Buyer không thấy địa chỉ người bán), hàng đấu giá về kho Luna Cyana (mã nằm ở return_package).
ALTER TABLE ops.complaint ADD COLUMN IF NOT EXISTS return_waybill_code varchar(40);

-- Khiếu nại đang chờ gửi trả về người bán mà chưa có vận đơn: tạo mã bù
UPDATE ops.complaint
SET return_waybill_code = 'GHNRT' || upper(substr(md5(random()::text || complaint_id::text), 1, 8))
WHERE status = 'AWAITING_RETURN' AND return_to = 'SELLER' AND return_waybill_code IS NULL;

-- Hàng về kho: dùng mã của kiện hoàn đã tạo
UPDATE ops.complaint c SET return_waybill_code = r.tracking_code
FROM ops.return_package r
WHERE r.complaint_id = c.complaint_id AND c.return_waybill_code IS NULL AND r.tracking_code IS NOT NULL;
