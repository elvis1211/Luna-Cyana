-- GHN demo cho đơn gửi hàng Premium về kho (đặc tả v0.8 mục 5.4, 7.1: MVP chạy GHN demo).
-- Khi chưa cấu hình GHN, hệ thống ghi nhận "GHN đã lấy hàng" và "GHN đã giao tới kho" để Operations nhận hàng được ngay.
-- ARRIVED = GHN đã giao kiện tới kho, chờ Operations mở kiện, chụp ảnh và tick checklist.
ALTER TABLE ops.inbound_order
    ADD COLUMN picked_up_at TIMESTAMPTZ,
    ADD COLUMN arrived_at   TIMESTAMPTZ,
    DROP CONSTRAINT inbound_order_status_check;
ALTER TABLE ops.inbound_order ADD CONSTRAINT inbound_order_status_check
    CHECK (status IN ('IN_TRANSIT', 'ARRIVED', 'RECEIVED', 'ISSUE', 'CANCELLED'));
