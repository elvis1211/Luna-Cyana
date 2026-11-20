-- SCRUM-553 đến SCRUM-558: dữ liệu cho 4 nhóm Staff còn lại (AUCTION ký gửi & phiên, OPERATIONS kho,
-- FINANCE giải ngân/COD/hoàn tiền/sự cố, SUPPORT khiếu nại) và thông báo cho Staff.
-- Quyết định 20/11/2026 (ghi trong docs/STAFF_BACKEND_GAPS.md): theo Sprint 5 mục 3 không duyệt kép cho
-- điều chỉnh tồn kho và giải ngân; phí ký gửi, hoa hồng, SLA đọc từ cấu hình vì BA chưa chốt.

-- ===================================================================== quyền mới
INSERT INTO identity.permission (permission_name, code)
VALUES
    ('View complaints', 'COMPLAINT.VIEW'),
    ('Handle complaints', 'COMPLAINT.HANDLE'),
    ('View refunds', 'REFUND.VIEW'),
    ('Record refunds', 'REFUND.CREATE'),
    ('Adjust inventory value', 'INVENTORY.ADJUST'),
    ('Reconcile payments (COD, gateway incidents)', 'PAYMENT.RECONCILE')
ON CONFLICT (code) DO NOTHING;

INSERT INTO identity.group_permission (group_code, permission_id)
SELECT g.group_code, p.permission_id
FROM (VALUES
    ('SUPPORT', 'COMPLAINT.VIEW'),
    ('SUPPORT', 'COMPLAINT.HANDLE'),
    ('FINANCE', 'REFUND.VIEW'),
    ('FINANCE', 'REFUND.CREATE'),
    ('FINANCE', 'PAYMENT.RECONCILE'),
    ('OPERATIONS', 'INVENTORY.ADJUST')
) AS g(group_code, code)
JOIN identity.permission p ON p.code = g.code
ON CONFLICT DO NOTHING;

-- ADMIN có toàn bộ quyền (như V23)
INSERT INTO identity.role_permission (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM identity.role r
JOIN identity.permission p ON p.code IN ('COMPLAINT.VIEW', 'COMPLAINT.HANDLE', 'REFUND.VIEW', 'REFUND.CREATE',
                                         'INVENTORY.ADJUST', 'PAYMENT.RECONCILE')
WHERE r.role_name = 'ADMIN'
ON CONFLICT DO NOTHING;

-- ===================================================================== AUCTION: phiên nhiều lô
CREATE TABLE ops.auction_session (
    session_id    BIGSERIAL PRIMARY KEY,
    name          VARCHAR(200) NOT NULL,
    categories    TEXT[]       NOT NULL DEFAULT '{}',
    foreword      TEXT,
    starts_at     TIMESTAMPTZ  NOT NULL,
    ends_at       TIMESTAMPTZ  NOT NULL,
    settings      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    lot_ids       BIGINT[]     NOT NULL DEFAULT '{}',
    status        VARCHAR(20)  NOT NULL CHECK (status IN ('DRAFT', 'SCHEDULED')),
    created_by    BIGINT       NOT NULL REFERENCES identity.users (user_id),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    published_at  TIMESTAMPTZ,
    CHECK (ends_at > starts_at)
);
-- Mỗi Staff giữ tối đa một bản nháp
CREATE UNIQUE INDEX uq_auction_session_one_draft ON ops.auction_session (created_by) WHERE status = 'DRAFT';

ALTER TABLE auction.auction ADD COLUMN session_id BIGINT REFERENCES ops.auction_session (session_id);
CREATE INDEX ix_auction_session ON auction.auction (session_id) WHERE session_id IS NOT NULL;

-- ===================================================================== Ký gửi (seller → AUCTION)
CREATE TABLE ops.consignment (
    consignment_id   BIGSERIAL PRIMARY KEY,
    product_id       BIGINT       NOT NULL REFERENCES catalog.product (product_id),
    seller_id        BIGINT       NOT NULL REFERENCES identity.users (user_id),
    service_type     VARCHAR(10)  NOT NULL CHECK (service_type IN ('ONLINE', 'PREMIUM')),
    status           VARCHAR(30)  NOT NULL CHECK (status IN ('SUBMITTED', 'PROPOSED', 'REVISION_REQUESTED', 'ACCEPTED',
                         'FEE_PAID', 'INBOUND_CREATED', 'RECEIVED', 'DISCREPANCY', 'SCHEDULED', 'UNSOLD',
                         'WITHDRAWN', 'REJECTED')),
    desired_reserve  NUMERIC(15, 2) CHECK (desired_reserve IS NULL OR desired_reserve > 0),
    revision_reason  TEXT,
    reject_reason    TEXT,
    inspection_note  TEXT,
    fee_paid_at      TIMESTAMPTZ,
    auction_id       BIGINT REFERENCES auction.auction (auction_id),
    relist_request   JSONB,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- Một sản phẩm chỉ có một hồ sơ ký gửi đang xử lý
CREATE UNIQUE INDEX uq_consignment_active_product ON ops.consignment (product_id)
    WHERE status NOT IN ('WITHDRAWN', 'REJECTED', 'UNSOLD');
CREATE INDEX ix_consignment_seller ON ops.consignment (seller_id, created_at DESC);

CREATE TABLE ops.consignment_proposal (
    proposal_id            BIGSERIAL PRIMARY KEY,
    consignment_id         BIGINT        NOT NULL REFERENCES ops.consignment (consignment_id),
    version                INT           NOT NULL,
    market_value_tier      VARCHAR(30)   NOT NULL,
    assessed_market_value  NUMERIC(15, 2) NOT NULL CHECK (assessed_market_value > 0),
    starting_price         NUMERIC(15, 2) NOT NULL CHECK (starting_price > 0),
    reserve_price          NUMERIC(15, 2) NOT NULL CHECK (reserve_price >= starting_price),
    estimate_low           NUMERIC(15, 2) NOT NULL,
    estimate_high          NUMERIC(15, 2) NOT NULL CHECK (estimate_high >= estimate_low),
    bid_increment          NUMERIC(15, 2) NOT NULL CHECK (bid_increment > 0),
    buy_now_price          NUMERIC(15, 2),
    service_fee            NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (service_fee >= 0),
    commission_rate        NUMERIC(6, 4),
    session_id             BIGINT REFERENCES ops.auction_session (session_id),
    note                   TEXT,
    status                 VARCHAR(20)   NOT NULL CHECK (status IN ('ACTIVE', 'ACCEPTED', 'SUPERSEDED')),
    created_by             BIGINT        NOT NULL REFERENCES identity.users (user_id),
    created_at             TIMESTAMPTZ   NOT NULL DEFAULT now(),
    respond_by             TIMESTAMPTZ,
    UNIQUE (consignment_id, version)
);
CREATE UNIQUE INDEX uq_consignment_proposal_active ON ops.consignment_proposal (consignment_id) WHERE status = 'ACTIVE';

-- ===================================================================== OPERATIONS: nhập kho (ký gửi Premium)
CREATE TABLE ops.inbound_order (
    inbound_id          BIGSERIAL PRIMARY KEY,
    consignment_id      BIGINT       NOT NULL UNIQUE REFERENCES ops.consignment (consignment_id),
    warehouse_id        BIGINT REFERENCES catalog.warehouse (warehouse_id),
    status              VARCHAR(20)  NOT NULL CHECK (status IN ('IN_TRANSIT', 'RECEIVED', 'ISSUE')),
    method              VARCHAR(20)  NOT NULL DEFAULT 'CARRIER' CHECK (method IN ('CARRIER', 'DROP_OFF')),
    tracking_code       VARCHAR(60),
    seal_code           VARCHAR(40)  NOT NULL,
    declared_weight_kg  NUMERIC(8, 2),
    measured_weight_kg  NUMERIC(8, 2),
    box_intact          BOOLEAN,
    seal_intact         BOOLEAN,
    location_id         VARCHAR(40),
    receive_note        TEXT,
    photos              JSONB        NOT NULL DEFAULT '[]'::jsonb,
    received_at         TIMESTAMPTZ,
    received_by         BIGINT REFERENCES identity.users (user_id),
    issue_type          VARCHAR(30) CHECK (issue_type IS NULL OR issue_type IN ('DAMAGED', 'SEAL_BROKEN', 'WEIGHT_MISMATCH', 'OTHER')),
    issue_reason        TEXT,
    issue_reported_at   TIMESTAMPTZ,
    issue_reported_by   BIGINT REFERENCES identity.users (user_id),
    seller_response     VARCHAR(10) CHECK (seller_response IS NULL OR seller_response IN ('ACCEPT', 'DISPUTE')),
    response_note       TEXT,
    responded_at        TIMESTAMPTZ,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ===================================================================== OPERATIONS: xuất kho đơn đã thanh toán
CREATE TABLE ops.outbound_package (
    outbound_id     BIGSERIAL PRIMARY KEY,
    order_id        BIGINT       NOT NULL UNIQUE REFERENCES commerce.orders (order_id),
    status          VARCHAR(20)  NOT NULL CHECK (status IN ('PACKING', 'READY', 'HANDED_OVER')),
    carrier         VARCHAR(30)  NOT NULL DEFAULT 'GHN',
    seal_code       VARCHAR(40)  NOT NULL,
    tracking_code   VARCHAR(60),
    handed_over_at  TIMESTAMPTZ,
    handed_over_by  BIGINT REFERENCES identity.users (user_id),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ===================================================================== SUPPORT: khiếu nại trả hàng (buyer → SUPPORT)
CREATE TABLE ops.complaint (
    complaint_id   BIGSERIAL PRIMARY KEY,
    order_id       BIGINT       NOT NULL REFERENCES commerce.orders (order_id),
    product_id     BIGINT       NOT NULL REFERENCES catalog.product (product_id),
    buyer_id       BIGINT       NOT NULL REFERENCES identity.users (user_id),
    reason         VARCHAR(30)  NOT NULL CHECK (reason IN ('DEFECTIVE', 'DAMAGED', 'NOT_AS_DESCRIBED', 'MISSING_PARTS')),
    statement      TEXT         NOT NULL,
    seal_intact    BOOLEAN      NOT NULL DEFAULT TRUE,
    evidence       JSONB        NOT NULL DEFAULT '[]'::jsonb,
    status         VARCHAR(20)  NOT NULL CHECK (status IN ('NEW', 'AWAITING_RETURN', 'REJECTED', 'REFUNDED')),
    decision_by    BIGINT REFERENCES identity.users (user_id),
    decision_at    TIMESTAMPTZ,
    decision_note  TEXT,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- Mỗi sản phẩm trong một đơn chỉ có một khiếu nại chưa bị từ chối
CREATE UNIQUE INDEX uq_complaint_open ON ops.complaint (order_id, product_id) WHERE status <> 'REJECTED';

-- Kiện hoàn về kho sau khi SUPPORT chấp nhận (OPERATIONS kiểm tra)
CREATE TABLE ops.return_package (
    complaint_id     BIGINT       PRIMARY KEY REFERENCES ops.complaint (complaint_id),
    stage            VARCHAR(20)  NOT NULL CHECK (stage IN ('AWAITING', 'INSPECTING', 'COMPLETED')),
    check_result     VARCHAR(20)  NOT NULL DEFAULT 'PENDING' CHECK (check_result IN ('PENDING', 'SUSPECTED', 'MATCHED')),
    check_note       TEXT,
    expected_tag     VARCHAR(40)  NOT NULL,
    carrier          VARCHAR(30)  NOT NULL DEFAULT 'GHN',
    tracking_code    VARCHAR(60)  NOT NULL,
    arrived_at       TIMESTAMPTZ,
    resolution       VARCHAR(30) CHECK (resolution IS NULL OR resolution IN ('RESTOCKED', 'RETURNED_TO_SELLER', 'ESCALATED')),
    packaging_ok     BOOLEAN,
    wear_matches     BOOLEAN,
    media            JSONB        NOT NULL DEFAULT '[]'::jsonb,
    completed_at     TIMESTAMPTZ,
    completed_by     BIGINT REFERENCES identity.users (user_id),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ===================================================================== OPERATIONS: điều chỉnh giá trị tồn kho (áp dụng ngay, có audit)
CREATE TABLE ops.inventory_adjustment (
    adjustment_id    BIGSERIAL PRIMARY KEY,
    inventory_id     BIGINT        NOT NULL REFERENCES catalog.inventory (inventory_id),
    adjustment_type  VARCHAR(20)   NOT NULL CHECK (adjustment_type IN ('DECREASE', 'INCREASE', 'WRITE_OFF', 'COUNT_DIFF')),
    delta            NUMERIC(15, 2) NOT NULL CHECK (delta <> 0),
    value_before     NUMERIC(15, 2) NOT NULL,
    value_after      NUMERIC(15, 2) NOT NULL CHECK (value_after >= 0),
    reason           TEXT          NOT NULL,
    evidence         JSONB         NOT NULL DEFAULT '[]'::jsonb,
    created_by       BIGINT        NOT NULL REFERENCES identity.users (user_id),
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now()
);
-- Giá trị bảo hiểm hiện tại của hiện vật trong kho (null = chưa điều chỉnh, dùng giá sản phẩm)
ALTER TABLE catalog.inventory ADD COLUMN insured_value NUMERIC(15, 2) CHECK (insured_value IS NULL OR insured_value >= 0);

-- ===================================================================== FINANCE: giải ngân cho seller
CREATE TABLE commerce.payout (
    payout_id        BIGSERIAL PRIMARY KEY,
    order_id         BIGINT        NOT NULL REFERENCES commerce.orders (order_id),
    seller_id        BIGINT        NOT NULL REFERENCES identity.users (user_id),
    source           VARCHAR(20)   NOT NULL CHECK (source IN ('AUCTION', 'DIRECT_SALE')),
    product_name     VARCHAR(255)  NOT NULL,
    gross_amount     NUMERIC(15, 2) NOT NULL CHECK (gross_amount >= 0),
    commission_rate  NUMERIC(6, 4) NOT NULL,
    platform_fee     NUMERIC(15, 2) NOT NULL CHECK (platform_fee >= 0),
    net_amount       NUMERIC(15, 2) NOT NULL CHECK (net_amount >= 0),
    payment_method   VARCHAR(10)   NOT NULL CHECK (payment_method IN ('COD', 'WALLET')),
    delivered_at     TIMESTAMPTZ   NOT NULL,
    eligible_at      TIMESTAMPTZ   NOT NULL,
    status           VARCHAR(20)   NOT NULL CHECK (status IN ('NOT_ELIGIBLE', 'ELIGIBLE', 'ON_HOLD', 'RELEASED')),
    hold_reason      TEXT,
    proposed_by      BIGINT REFERENCES identity.users (user_id),
    proposed_at      TIMESTAMPTZ,
    released_by      BIGINT REFERENCES identity.users (user_id),
    released_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    UNIQUE (order_id, seller_id)
);

-- Đối soát tiền thu hộ COD theo từng đơn
CREATE TABLE commerce.cod_reconciliation (
    order_id         BIGINT        PRIMARY KEY REFERENCES commerce.orders (order_id),
    received_amount  NUMERIC(15, 2) NOT NULL CHECK (received_amount >= 0),
    reconciled_by    BIGINT        NOT NULL REFERENCES identity.users (user_id),
    reconciled_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- Hoàn tiền cho khiếu nại đã chấp nhận (mỗi khiếu nại hoàn một lần)
CREATE TABLE commerce.complaint_refund (
    refund_id      BIGSERIAL PRIMARY KEY,
    complaint_id   BIGINT        NOT NULL UNIQUE REFERENCES ops.complaint (complaint_id),
    buyer_id       BIGINT        NOT NULL REFERENCES identity.users (user_id),
    amount         NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    note           TEXT,
    recorded_by    BIGINT        NOT NULL REFERENCES identity.users (user_id),
    recorded_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- Sự cố cổng thanh toán của người thắng (FINANCE xác minh lỗi cổng hay lỗi người mua)
CREATE TABLE commerce.payment_incident (
    incident_id     BIGSERIAL PRIMARY KEY,
    auction_id      BIGINT       NOT NULL UNIQUE REFERENCES auction.auction (auction_id),
    winner_id       BIGINT       NOT NULL REFERENCES identity.users (user_id),
    status          VARCHAR(30)  NOT NULL CHECK (status IN ('PENDING', 'GATEWAY_ERROR', 'NOT_GATEWAY_ERROR')),
    decided_by      BIGINT REFERENCES identity.users (user_id),
    decided_at      TIMESTAMPTZ,
    decision_note   TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ===================================================================== Thông báo cho Staff (SCRUM-558)
CREATE TABLE ops.staff_notification (
    notification_id  BIGSERIAL PRIMARY KEY,
    user_id          BIGINT        NOT NULL REFERENCES identity.users (user_id),
    kind             VARCHAR(40)   NOT NULL,
    title            VARCHAR(200)  NOT NULL,
    body             TEXT          NOT NULL,
    link             VARCHAR(300),
    -- Khoá nguồn để job sinh thông báo chạy lặp vẫn chỉ tạo một lần
    source_key       VARCHAR(120)  NOT NULL UNIQUE,
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    read_at          TIMESTAMPTZ
);
CREATE INDEX ix_staff_notification_user ON ops.staff_notification (user_id, created_at DESC);
CREATE INDEX ix_staff_notification_unread ON ops.staff_notification (user_id) WHERE read_at IS NULL;
