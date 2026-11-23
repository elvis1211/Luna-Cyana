-- Ký gửi Online/Premium theo đặc tả v0.8 mục 5.2, 5.4-5.7 và 6.7 (BR-APP-01, BR-APP-02, BR-CON-02, BR-CON-03, BR-FEE-05).

-- Trạng thái mới:
--   VERIFIED       Premium: Auction đã kiểm tra hàng tại kho khớp hồ sơ, đủ điều kiện xếp lịch
--   NOT_COMPLETED  phiên có Winner nhưng Winner bùng (giao dịch không hoàn tất), chờ Seller chọn tái đấu giá / đóng
--   CLOSED         Seller không tái đấu giá sau UNSOLD / Winner bùng (đã xử lý hoàn phí nếu được)
ALTER TABLE ops.consignment DROP CONSTRAINT consignment_status_check;
ALTER TABLE ops.consignment ADD CONSTRAINT consignment_status_check CHECK (status IN ('SUBMITTED', 'PROPOSED', 'REVISION_REQUESTED',
    'ACCEPTED', 'FEE_PAID', 'INBOUND_CREATED', 'RECEIVED', 'DISCREPANCY', 'VERIFIED', 'SCHEDULED', 'UNSOLD', 'NOT_COMPLETED',
    'CLOSED', 'WITHDRAWN', 'REJECTED'));

DROP INDEX ops.uq_consignment_active_product;
CREATE UNIQUE INDEX uq_consignment_active_product ON ops.consignment (product_id)
    WHERE status NOT IN ('WITHDRAWN', 'REJECTED', 'UNSOLD', 'NOT_COMPLETED', 'CLOSED');

ALTER TABLE ops.consignment
    -- Số phí thực trả (để hoàn theo tỷ lệ và hoàn chênh lệch khi điều chỉnh tier)
    ADD COLUMN fee_paid_amount      NUMERIC(15, 2) CHECK (fee_paid_amount IS NULL OR fee_paid_amount >= 0),
    -- Quyền lợi một lần sau UNSOLD / Winner bùng: tái đấu giá miễn phí HOẶC hoàn phí (BR-CON-03, BR-FEE-05)
    ADD COLUMN relist_benefit_used  BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN relist_count         INTEGER NOT NULL DEFAULT 0 CHECK (relist_count >= 0),
    -- Kết luận kiểm tra hàng Premium của AUCTION: MATCH, ADJUST, WITHDRAW, REJECT
    ADD COLUMN premium_check_decision VARCHAR(10) CHECK (premium_check_decision IS NULL
        OR premium_check_decision IN ('MATCH', 'ADJUST', 'WITHDRAW', 'REJECT')),
    ADD COLUMN premium_check_note   TEXT,
    ADD COLUMN premium_checked_at   TIMESTAMPTZ,
    ADD COLUMN premium_checked_by   BIGINT REFERENCES identity.users (user_id);
UPDATE ops.consignment c SET fee_paid_amount = p.service_fee
FROM ops.consignment_proposal p
WHERE c.fee_paid_at IS NOT NULL AND p.consignment_id = c.consignment_id AND p.status = 'ACCEPTED';

-- Báo giá điều chỉnh sau khi kiểm tra hàng (phí đã trả trước đó): Seller đồng ý thì không phải trả phí lần nữa
ALTER TABLE ops.consignment_proposal ADD COLUMN fee_already_paid BOOLEAN NOT NULL DEFAULT false;

-- Checklist 4 mục của OPERATIONS khi nhận hàng (mục 5.6): chỉ ghi dữ kiện, không kết luận
ALTER TABLE ops.inbound_order
    ADD COLUMN checklist JSONB,
    DROP CONSTRAINT inbound_order_status_check;
ALTER TABLE ops.inbound_order ADD CONSTRAINT inbound_order_status_check
    CHECK (status IN ('IN_TRANSIT', 'RECEIVED', 'ISSUE', 'CANCELLED'));

-- Trả hàng Premium về Seller (rút sau khi tới kho, bị từ chối, hoặc không tái đấu giá); Seller chịu phí ship
CREATE TABLE ops.consignment_return (
    return_id        BIGSERIAL    PRIMARY KEY,
    consignment_id   BIGINT       NOT NULL UNIQUE REFERENCES ops.consignment (consignment_id),
    reason           VARCHAR(20)  NOT NULL CHECK (reason IN ('WITHDRAWN', 'REJECTED', 'CLOSED')),
    shipping_paid_by VARCHAR(10)  NOT NULL DEFAULT 'SELLER' CHECK (shipping_paid_by IN ('SELLER', 'PLATFORM')),
    status           VARCHAR(20)  NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'HANDED_OVER')),
    tracking_code    VARCHAR(100),
    note             TEXT,
    handed_over_at   TIMESTAMPTZ,
    handed_over_by   BIGINT REFERENCES identity.users (user_id),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
