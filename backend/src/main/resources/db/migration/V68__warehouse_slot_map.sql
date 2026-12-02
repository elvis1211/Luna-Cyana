-- Sơ đồ kho: mỗi kho chia dãy (zone) > kệ (rack) > tầng (level, 1 = sát sàn) > ô (position).
-- Mỗi ô có sức chịu tải tối đa theo tầng: tầng thấp chịu đồ nặng, tầng cao chỉ để đồ nhẹ (đồ nặng để dưới, đồ nhẹ để trên).
-- Ô đang chứa kiện nào thì ghi inbound_id (mỗi kiện chỉ nằm ở một ô). Kiện đã rời kho (trả Seller / bàn giao GHN) thì ô
-- được coi là trống khi đọc, không cần dọn tay.
CREATE TABLE ops.warehouse_slot (
    slot_id         BIGSERIAL PRIMARY KEY,
    warehouse_id    BIGINT        NOT NULL REFERENCES catalog.warehouse (warehouse_id),
    slot_code       VARCHAR(40)   NOT NULL,
    zone            VARCHAR(4)    NOT NULL,
    rack            INT           NOT NULL CHECK (rack > 0),
    level           INT           NOT NULL CHECK (level > 0),
    position        INT           NOT NULL CHECK (position > 0),
    max_weight_kg   NUMERIC(8, 2) NOT NULL CHECK (max_weight_kg > 0),
    inbound_id      BIGINT UNIQUE REFERENCES ops.inbound_order (inbound_id),
    assigned_at     TIMESTAMPTZ,
    assigned_by     BIGINT REFERENCES identity.users (user_id),
    UNIQUE (warehouse_id, slot_code),
    UNIQUE (warehouse_id, zone, rack, level, position)
);

-- Bố cục mặc định (số dãy, kệ, tầng, ô và sức chịu tải từng tầng) nằm ở WarehouseLayout; kho chưa có ô nào được
-- tạo bố cục khi mở sơ đồ lần đầu, nên kho thêm sau này cũng có sơ đồ.
