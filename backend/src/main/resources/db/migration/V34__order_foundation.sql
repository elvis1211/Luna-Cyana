-- Module đơn hàng (nền): mở rộng commerce.orders, KHÔNG tạo bảng song song.
-- commerce.orders đã được CheckoutService ghi từ V6; ticket này chỉ thêm cột và backfill dữ liệu cũ.
-- Trạng thái đơn (order_status) và trạng thái thanh toán (payment_status) là hai cột riêng (đặc tả mục 24).
-- order_status GIỮ NGUYÊN giá trị hiện tại (PAID, PAYMENT_PENDING, FAILED...) vì GhnService, GhtkService,
-- CartRepository, AuctionForfeitureRepository còn đọc nó; chuẩn hoá order_status để sprint 6.
-- Trước khi chạy: backend/src/test/sql/order_foundation_precheck.sql in số lượng để đối chiếu.

ALTER TABLE commerce.orders
    ADD COLUMN seller_id            BIGINT REFERENCES identity.users(user_id),
    ADD COLUMN payment_status       VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
    ADD COLUMN source_type          VARCHAR(20) NOT NULL DEFAULT 'AUCTION',
    ADD COLUMN checkout_id          UUID REFERENCES commerce.checkout_session(checkout_id),
    ADD COLUMN payment_method_code  VARCHAR(30),
    ADD COLUMN platform_fee         NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
    -- Cột để sprint 6 gắn xác nhận 30 phút và huỷ đơn mà không phải đổi bảng.
    ADD COLUMN confirm_deadline     TIMESTAMPTZ,
    ADD COLUMN confirmed_at         TIMESTAMPTZ,
    ADD COLUMN cancelled_at         TIMESTAMPTZ,
    ADD COLUMN cancel_reason        TEXT,
    ADD COLUMN cancelled_by         VARCHAR(20),
    ADD CONSTRAINT chk_orders_payment_status CHECK (payment_status IN ('UNPAID','PENDING','PAID','HELD')),
    ADD CONSTRAINT chk_orders_source_type CHECK (source_type IN ('AUCTION','BUY_NOW','DIRECT_SALE'));

-- Lịch sử trạng thái: thêm người thực hiện và lý do (nullable, các dòng cũ không bị ảnh hưởng).
ALTER TABLE commerce.order_status_history
    ADD COLUMN actor_type VARCHAR(20),
    ADD COLUMN actor_id   BIGINT,
    ADD COLUMN reason     TEXT;

-- 1) payment_status: lấy từ bảng payment; đơn cũ không có dòng payment thì dựa vào order_status cũ.
UPDATE commerce.orders o SET payment_status = CASE
    WHEN EXISTS (SELECT 1 FROM commerce.payment p WHERE p.order_id = o.order_id AND p.status = 'SUCCESS') THEN 'PAID'
    WHEN EXISTS (SELECT 1 FROM commerce.payment p WHERE p.order_id = o.order_id AND p.status = 'PENDING') THEN 'PENDING'
    WHEN o.order_status = 'PAID' THEN 'PAID'
    ELSE 'UNPAID'
END;

-- 2) Phương thức thanh toán của lần thanh toán mới nhất.
UPDATE commerce.orders o SET payment_method_code = m.provider_code
FROM (SELECT DISTINCT ON (p.order_id) p.order_id, pm.provider_code
      FROM commerce.payment p JOIN commerce.payment_method pm ON pm.method_id = p.method_id
      ORDER BY p.order_id, p.payment_id DESC) m
WHERE m.order_id = o.order_id;

-- 3) Seller của đơn = chủ kho của dòng hàng đầu tiên (1 đơn = 1 Seller).
UPDATE commerce.orders o SET seller_id = s.user_id
FROM (SELECT DISTINCT ON (op.order_id) op.order_id, i.user_id
      FROM trading.order_product op JOIN catalog.inventory i ON i.inventory_id = op.inventory_id
      ORDER BY op.order_id, op.order_product_id) s
WHERE s.order_id = o.order_id;
UPDATE commerce.orders o SET seller_id = s.user_id
FROM (SELECT DISTINCT ON (op.order_id) op.order_id, i.user_id
      FROM trading.order_product op JOIN catalog.inventory i ON i.product_id = op.product_id
      ORDER BY op.order_id, op.order_product_id, i.inventory_id) s
WHERE s.order_id = o.order_id AND o.seller_id IS NULL;

-- 4) Nguồn đơn: BUY_NOW khi mọi phiên trong đơn đều chốt bằng Mua ngay (S-25); còn lại là AUCTION.
UPDATE commerce.orders o SET source_type = 'BUY_NOW'
WHERE EXISTS (SELECT 1 FROM commerce.auction_settlement s WHERE s.order_id = o.order_id)
  AND NOT EXISTS (SELECT 1 FROM commerce.auction_settlement s JOIN auction.auction a ON a.auction_id = s.auction_id
                  WHERE s.order_id = o.order_id AND a.closed_by_buy_now = false);

-- 5) Liên kết đơn với checkout: snapshot lưu orderId dạng ORD-005 (PublicId.format("ORD", id)).
UPDATE commerce.orders o SET checkout_id = c.checkout_id
FROM commerce.checkout_session c
WHERE COALESCE(c.snapshot->>'orderId', c.snapshot->>'order_id') =
      'ORD-' || CASE WHEN o.order_id < 100 THEN lpad(o.order_id::text, 3, '0') ELSE o.order_id::text END;

CREATE INDEX idx_orders_buyer_time  ON commerce.orders(user_id, order_time DESC, order_id DESC);
CREATE INDEX idx_orders_seller_time ON commerce.orders(seller_id, order_time DESC, order_id DESC) WHERE seller_id IS NOT NULL;
CREATE INDEX idx_orders_checkout    ON commerce.orders(checkout_id) WHERE checkout_id IS NOT NULL;

-- Kiểm tra sau backfill: chỉ báo, không làm hỏng khởi động nếu dữ liệu dev có đơn mồ côi.
DO $$
DECLARE total BIGINT; no_seller BIGINT; paid BIGINT; paid_ok BIGINT;
BEGIN
    SELECT count(*) INTO total FROM commerce.orders;
    SELECT count(*) INTO no_seller FROM commerce.orders WHERE seller_id IS NULL;
    SELECT count(*) INTO paid FROM commerce.orders WHERE payment_status = 'PAID';
    SELECT count(*) INTO paid_ok FROM commerce.orders o WHERE EXISTS
        (SELECT 1 FROM commerce.payment p WHERE p.order_id = o.order_id AND p.status = 'SUCCESS');
    RAISE NOTICE 'V34 orders: total=%, payment_status PAID=%, co payment SUCCESS=%', total, paid, paid_ok;
    IF no_seller > 0 THEN
        RAISE WARNING 'V34: % don hang chua xac dinh duoc seller_id (khong co dong hang/kho); se khong hien trong /seller/orders', no_seller;
    END IF;
END $$;
