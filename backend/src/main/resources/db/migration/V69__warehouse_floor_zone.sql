-- Khu sàn / pallet cho hàng quá tải: kiện nặng hơn sức chịu tải lớn nhất của kệ được xếp trên pallet đặt sát sàn.
-- SHELF = ô trên kệ (dãy > kệ > tầng > ô), FLOOR = ô pallet trong khu sàn. Số ô pallet và sức chịu tải nằm ở WarehouseLayout;
-- kho chưa có khu sàn được bổ sung khi mở sơ đồ.
ALTER TABLE ops.warehouse_slot
    ADD COLUMN kind VARCHAR(10) NOT NULL DEFAULT 'SHELF' CHECK (kind IN ('SHELF', 'FLOOR'));
