-- Theo dõi đơn trả hàng ký gửi về Seller tới khi Seller nhận được hàng:
-- PENDING (kho chuẩn bị) -> HANDED_OVER (đã giao GHN) -> DELIVERED (GHN báo đã giao tới Seller) -> RECEIVED (Seller xác nhận đã nhận).
-- Seller có thể xác nhận ngay khi hàng đã giao GHN (GHN chưa báo giao xong) để đóng đơn sớm.
ALTER TABLE ops.consignment_return DROP CONSTRAINT IF EXISTS consignment_return_status_check;
ALTER TABLE ops.consignment_return ADD CONSTRAINT consignment_return_status_check
    CHECK (status IN ('PENDING', 'HANDED_OVER', 'DELIVERED', 'RECEIVED'));

ALTER TABLE ops.consignment_return
    ADD COLUMN delivered_at  TIMESTAMPTZ,
    ADD COLUMN received_at   TIMESTAMPTZ;
