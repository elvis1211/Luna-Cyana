-- Một ô pallet ở khu sàn chất được nhiều kiện: tổng cân nặng không quá sức chịu tải của ô và số kiện không quá max_items.
-- Ô trên kệ vẫn 1 kiện (max_items = 1). Việc "kiện nằm ở ô nào" chuyển từ cột warehouse_slot.inbound_id sang bảng riêng.
-- Mỗi kiện chỉ nằm ở một ô (inbound_id UNIQUE). Kiện đã rời kho được bỏ qua khi tính tải, không cần dọn tay.
CREATE TABLE ops.warehouse_slot_item (
    slot_id      BIGINT       NOT NULL REFERENCES ops.warehouse_slot (slot_id),
    inbound_id   BIGINT       NOT NULL UNIQUE REFERENCES ops.inbound_order (inbound_id),
    assigned_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    assigned_by  BIGINT REFERENCES identity.users (user_id),
    PRIMARY KEY (slot_id, inbound_id)
);

INSERT INTO ops.warehouse_slot_item (slot_id, inbound_id, assigned_at, assigned_by)
SELECT slot_id, inbound_id, coalesce(assigned_at, now()), assigned_by
FROM ops.warehouse_slot
WHERE inbound_id IS NOT NULL;

ALTER TABLE ops.warehouse_slot
    DROP COLUMN inbound_id,
    DROP COLUMN assigned_at,
    DROP COLUMN assigned_by,
    ADD COLUMN max_items INT NOT NULL DEFAULT 1 CHECK (max_items > 0);

-- Số kiện tối đa mỗi ô pallet = WarehouseLayout.FLOOR_MAX_ITEMS (ô pallet tạo sau migration lấy từ hằng số đó)
UPDATE ops.warehouse_slot SET max_items = 4 WHERE kind = 'FLOOR';
