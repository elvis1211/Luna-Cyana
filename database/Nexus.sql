-- =====================================================================
-- DATABASE DAU GIA (AUCTION) - PostgreSQL
-- Tạo từ ERD, mỗi ô màu = 1 schema
--   identity  : (xanh dương) người dùng, phân quyền
--   trading   : (xanh lá)    bid, giỏ hàng/đơn hàng chi tiết, sản phẩm khuyến mãi
--   auction   : (cam)        phiên đấu giá, chiến dịch, mã giảm giá, tiền cọc
--   catalog   : (đỏ)         sản phẩm, danh mục, kho
--   commerce  : (tím)        giỏ hàng, đơn hàng, thanh toán, ví
--   logistics : (xám)        vận chuyển
-- Lưu ý: bảng "User" và "Order" là từ khoá của PostgreSQL nên đổi thành
--        identity.users và commerce.orders
-- =====================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS trading;
CREATE SCHEMA IF NOT EXISTS auction;
CREATE SCHEMA IF NOT EXISTS catalog;
CREATE SCHEMA IF NOT EXISTS commerce;
CREATE SCHEMA IF NOT EXISTS logistics;

-- =====================================================================
-- 1. SCHEMA identity
-- =====================================================================

CREATE TABLE identity.users (
    user_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_name     VARCHAR(100) NOT NULL UNIQUE,
    password      VARCHAR(255) NOT NULL,
    gender        VARCHAR(10),
    user_mail     VARCHAR(255) NOT NULL UNIQUE,
    rating        NUMERIC(3,2) NOT NULL DEFAULT 0,
    phone_number  VARCHAR(20),
    date_of_birth DATE
);

CREATE TABLE identity.profile (
    profile_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id       BIGINT NOT NULL UNIQUE
                  REFERENCES identity.users(user_id) ON DELETE CASCADE,
    full_name     VARCHAR(150),
    avatar_url    TEXT,
    gender        VARCHAR(10),
    date_of_birth DATE,
    phone_number  VARCHAR(20)
);

CREATE TABLE identity.user_rating (
    user_id       BIGINT PRIMARY KEY
                  REFERENCES identity.users(user_id) ON DELETE CASCADE,
    avg_score     NUMERIC(3,2) NOT NULL DEFAULT 0,
    review_count  INT NOT NULL DEFAULT 0,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE identity.user_address (
    address_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT NOT NULL
                    REFERENCES identity.users(user_id) ON DELETE CASCADE,
    receiver_name   VARCHAR(150) NOT NULL,
    receiver_phone  VARCHAR(20)  NOT NULL,
    province        VARCHAR(100) NOT NULL,
    district        VARCHAR(100) NOT NULL,
    ward            VARCHAR(100) NOT NULL,
    street_detail   VARCHAR(255) NOT NULL,
    address_type    VARCHAR(30),
    is_default      BOOLEAN NOT NULL DEFAULT FALSE,
    status          VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE identity.role (
    role_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    role_name        VARCHAR(100) NOT NULL UNIQUE,
    role_description TEXT
);

CREATE TABLE identity.permission (
    permission_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    permission_name  VARCHAR(150) NOT NULL,
    code             VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE identity.role_permission (
    role_id        BIGINT NOT NULL REFERENCES identity.role(role_id) ON DELETE CASCADE,
    permission_id  BIGINT NOT NULL REFERENCES identity.permission(permission_id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE identity.role_user (
    role_id  BIGINT NOT NULL REFERENCES identity.role(role_id) ON DELETE CASCADE,
    user_id  BIGINT NOT NULL REFERENCES identity.users(user_id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, user_id)
);

CREATE TABLE identity.permission_user (
    permission_id  BIGINT NOT NULL REFERENCES identity.permission(permission_id) ON DELETE CASCADE,
    user_id        BIGINT NOT NULL REFERENCES identity.users(user_id) ON DELETE CASCADE,
    PRIMARY KEY (permission_id, user_id)
);

CREATE TABLE identity.refresh_token (
    token_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES identity.users(user_id) ON DELETE CASCADE,
    token_hash  VARCHAR(255) NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE identity.user_review (
    review_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reviewer_id  BIGINT NOT NULL REFERENCES identity.users(user_id),
    reviewee_id  BIGINT NOT NULL REFERENCES identity.users(user_id),
    order_id     BIGINT NOT NULL,                -- FK -> commerce.orders (thêm ở cuối file)
    score        SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 5),
    comment      TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (reviewer_id <> reviewee_id)
);

-- =====================================================================
-- 2. SCHEMA catalog
-- =====================================================================

CREATE TABLE catalog.category (
    category_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_name  VARCHAR(150) NOT NULL,
    description    TEXT,
    status         VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE catalog.warehouse (
    warehouse_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    warehouse_name     VARCHAR(150) NOT NULL,
    warehouse_address  VARCHAR(255) NOT NULL
);

CREATE TABLE catalog.product (
    product_id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id        BIGINT NOT NULL REFERENCES catalog.category(category_id),
    product_name       VARCHAR(255) NOT NULL,
    product_condition  VARCHAR(50),
    product_branch     VARCHAR(100),
    description        TEXT,
    price              NUMERIC(18,2) NOT NULL CHECK (price >= 0),
    status             VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE catalog.product_image (
    image_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id     BIGINT NOT NULL REFERENCES catalog.product(product_id) ON DELETE CASCADE,
    image_url      TEXT NOT NULL,
    is_primary     BOOLEAN NOT NULL DEFAULT FALSE,
    display_order  INT NOT NULL DEFAULT 0
);

CREATE TABLE catalog.inventory (
    inventory_id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id              BIGINT NOT NULL,        -- FK -> identity.users (thêm ở cuối file)
    warehouse_id         BIGINT NOT NULL REFERENCES catalog.warehouse(warehouse_id),
    product_id           BIGINT NOT NULL REFERENCES catalog.product(product_id),
    sku                  VARCHAR(100),
    reserved_quantity    INT NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
    total_quantity       INT NOT NULL DEFAULT 0 CHECK (total_quantity >= 0),
    unavailable_quantity INT NOT NULL DEFAULT 0 CHECK (unavailable_quantity >= 0)
);

-- =====================================================================
-- 3. SCHEMA auction
-- =====================================================================

CREATE TABLE auction.campaigns (
    campaigns_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name          VARCHAR(200) NOT NULL,
    start_date    TIMESTAMPTZ NOT NULL,
    end_date      TIMESTAMPTZ NOT NULL,
    description   TEXT,
    status        VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
    CHECK (end_date >= start_date)
);

CREATE TABLE auction.discount_codes (
    discount_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    campaigns_id         BIGINT NOT NULL REFERENCES auction.campaigns(campaigns_id) ON DELETE CASCADE,
    discount_name        VARCHAR(200) NOT NULL,
    code                 VARCHAR(50) NOT NULL UNIQUE,
    discount_value       NUMERIC(18,2) NOT NULL CHECK (discount_value >= 0),
    discount_type        VARCHAR(20) NOT NULL,   -- PERCENT / FIXED
    min_order_amount     NUMERIC(18,2) NOT NULL DEFAULT 0,
    max_discount_amount  NUMERIC(18,2),
    start_date           TIMESTAMPTZ NOT NULL,
    end_date             TIMESTAMPTZ NOT NULL,
    status               VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    usage_limit          INT,
    CHECK (end_date >= start_date)
);

CREATE TABLE auction.auction (
    auction_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id     BIGINT NOT NULL REFERENCES catalog.product(product_id),
    start_time     TIMESTAMPTZ NOT NULL,
    end_time       TIMESTAMPTZ NOT NULL,
    bid_increment  NUMERIC(18,2) NOT NULL CHECK (bid_increment > 0),
    start_price    NUMERIC(18,2) NOT NULL CHECK (start_price >= 0),
    spot_price     NUMERIC(18,2),                -- giá mua ngay
    status         VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_time > start_time)
);

CREATE TABLE auction.auction_deposit (
    deposit_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    auction_id       BIGINT NOT NULL REFERENCES auction.auction(auction_id),
    user_id          BIGINT NOT NULL,            -- FK -> identity.users (thêm ở cuối file)
    required_amount  NUMERIC(18,2) NOT NULL CHECK (required_amount >= 0),
    status           VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    paid_at          TIMESTAMPTZ,
    refunded_at      TIMESTAMPTZ,
    UNIQUE (auction_id, user_id)
);

-- =====================================================================
-- 4. SCHEMA commerce
-- =====================================================================

CREATE TABLE commerce.cart (
    cart_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL,                 -- FK -> identity.users (thêm ở cuối file)
    session_id  VARCHAR(255)
);

CREATE TABLE commerce.orders (
    order_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id           BIGINT NOT NULL,           -- FK -> identity.users
    discount_id       BIGINT,                    -- FK -> auction.discount_codes
    address_id        BIGINT NOT NULL,           -- FK -> identity.user_address
    order_time        TIMESTAMPTZ NOT NULL DEFAULT now(),
    order_status      VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    payment_deadline  TIMESTAMPTZ,
    shipping_fee      NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax               NUMERIC(18,2) NOT NULL DEFAULT 0,
    subtotal_amount   NUMERIC(18,2) NOT NULL DEFAULT 0,
    total_amount      NUMERIC(18,2) NOT NULL DEFAULT 0
);

CREATE TABLE commerce.payment_method (
    method_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    method_name    VARCHAR(100) NOT NULL,
    provider_code  VARCHAR(50),
    status         VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE commerce.payment (
    payment_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id    BIGINT NOT NULL REFERENCES commerce.orders(order_id),
    method_id   BIGINT NOT NULL REFERENCES commerce.payment_method(method_id),
    amount      NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
    currency    CHAR(3) NOT NULL DEFAULT 'VND',
    status      VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at     TIMESTAMPTZ
);

CREATE TABLE commerce.payment_transaction (
    transaction_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payment_id        BIGINT NOT NULL REFERENCES commerce.payment(payment_id),
    gateway_txn_ref   VARCHAR(100),
    txn_type          VARCHAR(30),
    response_code     VARCHAR(30),
    response_message  TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE commerce.refund (
    refund_id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payment_id  BIGINT NOT NULL REFERENCES commerce.payment(payment_id),
    amount      NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
    reason      TEXT,
    status      VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE commerce.wallet (
    wallet_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id       BIGINT NOT NULL UNIQUE,        -- FK -> identity.users
    balance       NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    held_balance  NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (held_balance >= 0),
    currency      CHAR(3) NOT NULL DEFAULT 'VND',
    status        VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE commerce.wallet_transaction (
    transaction_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    wallet_id         BIGINT NOT NULL REFERENCES commerce.wallet(wallet_id),
    transaction_type  VARCHAR(30) NOT NULL,
    amount            NUMERIC(18,2) NOT NULL,
    status            VARCHAR(30) NOT NULL DEFAULT 'PENDING'
);

-- =====================================================================
-- 5. SCHEMA trading
-- =====================================================================

CREATE TABLE trading.campaigns_product (
    campaigns_product_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    campaigns_id          BIGINT NOT NULL REFERENCES auction.campaigns(campaigns_id) ON DELETE CASCADE,
    product_id            BIGINT NOT NULL REFERENCES catalog.product(product_id) ON DELETE CASCADE,
    discount_percent      NUMERIC(5,2) CHECK (discount_percent BETWEEN 0 AND 100),
    discount_amount       NUMERIC(18,2) CHECK (discount_amount >= 0),
    max_quantity          INT,
    status                VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    UNIQUE (campaigns_id, product_id)
);

CREATE TABLE trading.bid (
    bid_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL,                 -- FK -> identity.users (thêm ở cuối file)
    auction_id  BIGINT NOT NULL REFERENCES auction.auction(auction_id),
    bid_amount  NUMERIC(18,2) NOT NULL CHECK (bid_amount > 0),
    bid_time    TIMESTAMPTZ NOT NULL DEFAULT now(),
    status      VARCHAR(30) NOT NULL DEFAULT 'VALID'
);

CREATE TABLE trading.cart_product (
    cart_product_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cart_id          BIGINT NOT NULL REFERENCES commerce.cart(cart_id) ON DELETE CASCADE,
    product_id       BIGINT NOT NULL REFERENCES catalog.product(product_id),
    quantity         INT NOT NULL CHECK (quantity > 0),
    unit_price       NUMERIC(18,2) NOT NULL CHECK (unit_price >= 0),
    UNIQUE (cart_id, product_id)
);

CREATE TABLE trading.order_product (
    order_product_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id          BIGINT NOT NULL REFERENCES commerce.orders(order_id) ON DELETE CASCADE,
    product_id        BIGINT NOT NULL REFERENCES catalog.product(product_id),
    quantity          INT NOT NULL CHECK (quantity > 0),
    unit_price        NUMERIC(18,2) NOT NULL CHECK (unit_price >= 0)
);

-- =====================================================================
-- 6. SCHEMA logistics
-- =====================================================================

CREATE TABLE logistics.shipment (
    shipment_id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id                BIGINT NOT NULL REFERENCES commerce.orders(order_id),
    warehouse_id            BIGINT NOT NULL REFERENCES catalog.warehouse(warehouse_id),
    carrier_name            VARCHAR(100),
    tracking_number         VARCHAR(100),
    shipping_fee            NUMERIC(18,2) NOT NULL DEFAULT 0,
    weight                  NUMERIC(10,2),
    cod_amount              NUMERIC(18,2) NOT NULL DEFAULT 0,
    status                  VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    estimated_delivery_date DATE,
    shipped_at              TIMESTAMPTZ,
    delivered_at            TIMESTAMPTZ,
    failed_reason           TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 7. FOREIGN KEY GIỮA CÁC SCHEMA (tránh phụ thuộc vòng khi tạo bảng)
-- =====================================================================

ALTER TABLE identity.user_review
    ADD CONSTRAINT fk_user_review_order
    FOREIGN KEY (order_id) REFERENCES commerce.orders(order_id);

ALTER TABLE catalog.inventory
    ADD CONSTRAINT fk_inventory_user
    FOREIGN KEY (user_id) REFERENCES identity.users(user_id);

ALTER TABLE auction.auction_deposit
    ADD CONSTRAINT fk_auction_deposit_user
    FOREIGN KEY (user_id) REFERENCES identity.users(user_id);

ALTER TABLE commerce.cart
    ADD CONSTRAINT fk_cart_user
    FOREIGN KEY (user_id) REFERENCES identity.users(user_id);

ALTER TABLE commerce.orders
    ADD CONSTRAINT fk_orders_user
    FOREIGN KEY (user_id) REFERENCES identity.users(user_id),
    ADD CONSTRAINT fk_orders_discount
    FOREIGN KEY (discount_id) REFERENCES auction.discount_codes(discount_id),
    ADD CONSTRAINT fk_orders_address
    FOREIGN KEY (address_id) REFERENCES identity.user_address(address_id);

ALTER TABLE commerce.wallet
    ADD CONSTRAINT fk_wallet_user
    FOREIGN KEY (user_id) REFERENCES identity.users(user_id);

ALTER TABLE trading.bid
    ADD CONSTRAINT fk_bid_user
    FOREIGN KEY (user_id) REFERENCES identity.users(user_id);

-- =====================================================================
-- 8. INDEX cho các khoá ngoại thường truy vấn
-- =====================================================================

CREATE INDEX idx_user_address_user      ON identity.user_address(user_id);
CREATE INDEX idx_refresh_token_user     ON identity.refresh_token(user_id);
CREATE INDEX idx_user_review_reviewee   ON identity.user_review(reviewee_id);
CREATE INDEX idx_user_review_order      ON identity.user_review(order_id);

CREATE INDEX idx_product_category       ON catalog.product(category_id);
CREATE INDEX idx_product_image_product  ON catalog.product_image(product_id);
CREATE INDEX idx_inventory_product      ON catalog.inventory(product_id);
CREATE INDEX idx_inventory_warehouse    ON catalog.inventory(warehouse_id);
CREATE INDEX idx_inventory_user         ON catalog.inventory(user_id);

CREATE INDEX idx_discount_campaigns     ON auction.discount_codes(campaigns_id);
CREATE INDEX idx_auction_product        ON auction.auction(product_id);
CREATE INDEX idx_auction_status_end     ON auction.auction(status, end_time);
CREATE INDEX idx_deposit_user           ON auction.auction_deposit(user_id);

CREATE INDEX idx_bid_auction_amount     ON trading.bid(auction_id, bid_amount DESC);
CREATE INDEX idx_bid_user               ON trading.bid(user_id);
CREATE INDEX idx_order_product_order    ON trading.order_product(order_id);
CREATE INDEX idx_order_product_product  ON trading.order_product(product_id);
CREATE INDEX idx_cart_product_product   ON trading.cart_product(product_id);

CREATE INDEX idx_cart_user              ON commerce.cart(user_id);
CREATE INDEX idx_orders_user            ON commerce.orders(user_id);
CREATE INDEX idx_orders_status          ON commerce.orders(order_status);
CREATE INDEX idx_payment_order          ON commerce.payment(order_id);
CREATE INDEX idx_payment_txn_payment    ON commerce.payment_transaction(payment_id);
CREATE INDEX idx_refund_payment         ON commerce.refund(payment_id);
CREATE INDEX idx_wallet_txn_wallet      ON commerce.wallet_transaction(wallet_id);

CREATE INDEX idx_shipment_order         ON logistics.shipment(order_id);
CREATE INDEX idx_shipment_tracking      ON logistics.shipment(tracking_number);

COMMIT;
