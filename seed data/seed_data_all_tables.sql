-- =====================================================================
-- SEED SCHEMA identity
-- Chạy sau khi Flyway đã chạy thành công V1..V13 (role ADMIN nằm ở V13).
-- Mật khẩu được băm BCrypt-compatible bằng pgcrypto (không lưu plain text).
-- Chỉ tạo 3 tài khoản demo buyer@gmail.com, seller@gmail.com và admin@gmail.com.
-- Tài khoản Staff không seed: Admin tạo qua POST /api/v1/user/create.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

BEGIN;

-- Roles
INSERT INTO identity.role (role_name, role_description)
VALUES
    ('BUYER',  'Tài khoản người mua, tham gia đấu giá và mua hàng.'),
    ('SELLER', 'Tài khoản người bán, quản lý sản phẩm đưa lên đấu giá.')
ON CONFLICT (role_name) DO UPDATE
SET role_description = EXCLUDED.role_description;

-- Permissions cơ bản; có thể mở rộng theo permission codes backend đang dùng.
INSERT INTO identity.permission (permission_name, code)
VALUES
    ('View own profile',       'PROFILE_READ'),
    ('Update own profile',     'PROFILE_UPDATE'),
    ('Browse products',        'PRODUCT_READ'),
    ('Participate in auctions','AUCTION_BID'),
    ('Manage own products',    'PRODUCT_MANAGE'),
    ('View own orders',        'ORDER_READ'),
    ('Manage own wallet',      'WALLET_MANAGE')
ON CONFLICT (code) DO UPDATE
SET permission_name = EXCLUDED.permission_name;

-- Gán quyền cho role. Buyer không được gán quyền quản lý sản phẩm.
INSERT INTO identity.role_permission (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM identity.role r
JOIN identity.permission p ON p.code IN
    ('PROFILE_READ','PROFILE_UPDATE','PRODUCT_READ','AUCTION_BID','ORDER_READ','WALLET_MANAGE')
WHERE r.role_name = 'BUYER'
ON CONFLICT DO NOTHING;

INSERT INTO identity.role_permission (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM identity.role r
JOIN identity.permission p ON p.code IN
    ('PROFILE_READ','PROFILE_UPDATE','PRODUCT_READ','PRODUCT_MANAGE','ORDER_READ','WALLET_MANAGE')
WHERE r.role_name = 'SELLER'
ON CONFLICT DO NOTHING;

-- Thiếu role ADMIN thì dừng luôn, tránh tạo admin@gmail.com không có role.
DO $check$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM identity.role WHERE role_name = 'ADMIN') THEN
        RAISE EXCEPTION 'Thiếu role ADMIN: hãy chạy backend để Flyway áp dụng V13 trước.';
    END IF;
END
$check$;

-- Tạo / cập nhật đúng 3 tài khoản demo; mật khẩu: Abc@1234
-- pgcrypto crypt(..., gen_salt('bf')) tạo hash BCrypt tương thích Spring BCryptPasswordEncoder.
INSERT INTO identity.users
    (user_name, password, gender, user_mail, rating, phone_number, date_of_birth, is_verified, is_locked)
VALUES
    ('buyer',  crypt('Abc@1234', gen_salt('bf', 10)), NULL, 'buyer@gmail.com',  0, NULL, NULL, TRUE, FALSE),
    ('seller', crypt('Abc@1234', gen_salt('bf', 10)), NULL, 'seller@gmail.com', 0, NULL, NULL, TRUE, FALSE),
    ('admin',  crypt('Abc@1234', gen_salt('bf', 10)), NULL, 'admin@gmail.com',  0, NULL, NULL, TRUE, FALSE)
ON CONFLICT (user_mail) DO UPDATE
SET user_name    = EXCLUDED.user_name,
    password     = EXCLUDED.password,
    is_verified  = TRUE,
    is_locked    = FALSE;

-- Gắn role theo email; bảo đảm mỗi tài khoản có role tương ứng.
INSERT INTO identity.role_user (role_id, user_id)
SELECT r.role_id, u.user_id
FROM identity.role r
JOIN identity.users u ON
    (r.role_name = 'BUYER'  AND u.user_mail = 'buyer@gmail.com')
 OR (r.role_name = 'SELLER' AND u.user_mail = 'seller@gmail.com')
 OR (r.role_name = 'ADMIN'  AND u.user_mail = 'admin@gmail.com')
ON CONFLICT DO NOTHING;

-- Profile và rating cho cả ba tài khoản.
INSERT INTO identity.profile (user_id, full_name, gender, phone_number)
SELECT u.user_id,
       CASE u.user_mail
           WHEN 'buyer@gmail.com' THEN 'Demo Buyer'
           WHEN 'seller@gmail.com' THEN 'Demo Seller'
           WHEN 'admin@gmail.com' THEN 'Demo Admin'
       END,
       NULL, NULL
FROM identity.users u
WHERE u.user_mail IN ('buyer@gmail.com', 'seller@gmail.com', 'admin@gmail.com')
ON CONFLICT (user_id) DO UPDATE
SET full_name = EXCLUDED.full_name;

INSERT INTO identity.user_rating (user_id, avg_score, review_count)
SELECT u.user_id, 0, 0
FROM identity.users u
WHERE u.user_mail IN ('buyer@gmail.com', 'seller@gmail.com', 'admin@gmail.com')
ON CONFLICT (user_id) DO NOTHING;

-- Địa chỉ demo để seed đơn hàng (commerce.orders.address_id NOT NULL) có thể chạy.
INSERT INTO identity.user_address
    (user_id, receiver_name, receiver_phone, province, district, ward,
     street_detail, address_type, is_default, status)
SELECT u.user_id,
       CASE u.user_mail
           WHEN 'buyer@gmail.com' THEN 'Demo Buyer'
           WHEN 'seller@gmail.com' THEN 'Demo Seller'
           WHEN 'admin@gmail.com' THEN 'Demo Admin'
       END,
       CASE u.user_mail
           WHEN 'buyer@gmail.com' THEN '0900000001'
           WHEN 'seller@gmail.com' THEN '0900000002'
           WHEN 'admin@gmail.com' THEN '0900000003'
       END,
       'TP. Hồ Chí Minh', 'Quận 1', 'Bến Nghé',
       CASE u.user_mail
           WHEN 'buyer@gmail.com' THEN '12 Nguyễn Huệ'
           WHEN 'seller@gmail.com' THEN '25 Lê Lợi'
           WHEN 'admin@gmail.com' THEN '1 Công Xã Paris'
       END,
       'HOME', TRUE, 'ACTIVE'
FROM identity.users u
WHERE u.user_mail IN ('buyer@gmail.com', 'seller@gmail.com', 'admin@gmail.com')
  AND NOT EXISTS (
      SELECT 1
      FROM identity.user_address a
      WHERE a.user_id = u.user_id
        AND a.address_type = 'HOME'
        AND a.is_default = TRUE
  );

COMMIT;

-- =====================================================================
-- SEED DATA (dữ liệu mẫu để dev / demo)  -  PostgreSQL
-- =====================================================================
-- CÁCH CHẠY (SAU KHI backend đã chạy Flyway xong V1..V13 và đã có tài khoản):
--   docker exec -i nexus-postgres psql -U postgres -d Nexus < backend/src/main/resources/db/seed/seed_data.sql
--   (hoặc mở file này bằng DBeaver / pgAdmin rồi chạy cả file)
--
-- KHÔNG phải Flyway migration (nằm ngoài db/migration) nên app không tự chạy file này.
--
-- QUY ƯỚC
--   * Seed schema identity: 3 tài khoản demo buyer/seller/admin, role, permission, profile,
--     user_rating và địa chỉ. Mật khẩu cả ba: Abc@1234; cả ba đã verify.
--   * Dữ liệu sàn (product, auction, bid, ví, đơn hàng...) chỉ tạo cho tài khoản không phải ADMIN/STAFF.
--   * Mỗi tài khoản có đúng 5 product (tự bổ sung cho đủ 5 nếu đang thiếu)
--     -> kéo theo 5 x số_tài_khoản dòng ở catalog.product / product_image / inventory.
--   * Các bảng còn lại: 5 dòng/bảng.
--       - commerce.wallet có UNIQUE(user_id) nên chỉ có min(5, số_tài_khoản) dòng.
--       - Nhóm đơn hàng (orders, order_product, payment, payment_transaction, refund, shipment)
--         cần identity.user_address (orders.address_id NOT NULL). Chưa có địa chỉ nào thì nhóm
--         này được bỏ qua + báo NOTICE; thêm địa chỉ trong trang Profile rồi chạy lại file.
--   * Chạy lại được: bảng nào đã có dữ liệu thì bỏ qua; tài khoản mới chỉ được bù cho đủ 5 product.
--
-- ẢNH: đặt thư mục ảnh (1.png .. 10.png) cùng cấp với thư mục Nexus, rồi sửa v_image_base bên dưới
--   nếu tên thư mục không phải "images". URL ghi vào DB = v_image_base || '/' || <1..10> || '.png'
-- =====================================================================

DO $seed$
DECLARE
    -- ===================== CẤU HÌNH =====================
    v_image_base  text := '/images';    -- <<< SỬA Ở ĐÂY: thư mục chứa 1.png .. 10.png
    v_image_count int  := 10;            -- số ảnh có sẵn (1.png .. 10.png)
    v_per_user    int  := 5;             -- số product cho mỗi tài khoản
    -- ====================================================

    v_users bigint[];  n int;  m int;          -- m = số user có ví (tối đa 5)
    v_cats  bigint[];  v_whs bigint[];  v_pms bigint[];
    v_camps bigint[];  v_discs bigint[]; v_prods bigint[];
    v_wal   bigint[];

    ui int; k int; c int; i int; o int; vr int; cyc int;
    gseq int;
    t record;
    pid bigint;  new_id bigint;  pname text;  pstatus text;
    pr numeric;

    -- auction
    v_aprod  bigint[] := '{}';  v_aid bigint[] := '{}';  v_bidder bigint[] := '{}';
    v_start  numeric[] := '{}'; v_inc numeric[] := '{}';  v_dep numeric[] := '{}';
    v_st timestamptz;  v_en timestamptz;  v_status text;

    -- cart / order
    v_ended bigint[];  v_act bigint[];  v_cart bigint[] := '{}';  v_free bigint[];
    v_ord bigint[] := '{}';  v_pay bigint[] := '{}';
    w1 bigint;  w2 bigint;  cart_user bigint;
    buyer bigint;  owner_id bigint;  addr bigint;  wh bigint;
    unit_price numeric;  disc numeric;  ship numeric;  tax numeric;  total numeric;
    o_status text[] := ARRAY['PAID','SHIPPING','DELIVERED','PENDING','CANCELLED'];
    o_age    interval[] := ARRAY[interval '30 hours', interval '6 days', interval '14 days',
                                 interval '20 hours', interval '8 days'];
    p_status text[] := ARRAY['PAID','PAID','PAID','PENDING','REFUNDED'];
    p_method int[]  := ARRAY[1,2,4,5,3];   -- VNPay, MoMo, Bank Transfer, COD, Wallet
    s_status text[] := ARRAY['PENDING','IN_TRANSIT','DELIVERED','PENDING','FAILED'];
    s_carrier text[] := ARRAY['GHN','GHTK','Viettel Post','J&T Express','Ahamove'];
    s_weight numeric[] := ARRAY[0.80,1.50,0.40,2.20,3.00];
BEGIN
    -- ----------------------------------------------------------------
    -- 0. Lấy tài khoản đã seed ở schema identity
    -- ----------------------------------------------------------------
    SELECT array_agg(u.user_id ORDER BY u.user_id) INTO v_users
      FROM identity.users u
     WHERE NOT EXISTS (
         SELECT 1
           FROM identity.role_user ru
           JOIN identity.role r ON r.role_id = ru.role_id
          WHERE ru.user_id = u.user_id
            AND r.role_name IN ('ADMIN', 'STAFF')
     );
    IF v_users IS NULL THEN
        RAISE EXCEPTION 'identity.users đang trống: hãy chạy phần seed schema identity trước.';
    END IF;
    n := cardinality(v_users);
    m := LEAST(5, n);

    -- ----------------------------------------------------------------
    -- 1. catalog: category, warehouse
    -- ----------------------------------------------------------------
    -- 15 danh mục chuẩn (Spec v0.6 mục 3.1, BR-CAT-01), cùng tên và thứ tự với Flyway V23_1.
    -- Flyway đã chèn sẵn nên thường không chèn thêm gì; ON CONFLICT dựa vào UNIQUE (category_name) của V29
    -- => chạy lại không tạo trùng. Không thêm/đổi tên danh mục ở đây.
    INSERT INTO catalog.category (category_name, description, status)
    SELECT v.category_name, NULL, 'ACTIVE'
    FROM (VALUES
        (1,  'Đồng hồ'),
        (2,  'Túi xách hàng hiệu'),
        (3,  'Trang sức & đá quý'),
        (4,  'Sneakers'),
        (5,  'Trading Card'),
        (6,  'Figure & mô hình'),
        (7,  'LEGO sưu tầm'),
        (8,  'Đồ cổ'),
        (9,  'Tranh nghệ thuật'),
        (10, 'Máy ảnh & ống kính'),
        (11, 'Nhạc cụ'),
        (12, 'Điện thoại'),
        (13, 'Laptop'),
        (14, 'Nước hoa cao cấp'),
        (15, 'Xe sưu tầm')
    ) AS v(sort_order, category_name)
    ORDER BY v.sort_order
    ON CONFLICT (category_name) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM catalog.warehouse) THEN
        INSERT INTO catalog.warehouse (warehouse_name, warehouse_address) VALUES
            ('Nexus Vault Hồ Chí Minh', '12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh'),
            ('Nexus Vault Hà Nội',      '25 Tràng Tiền, Hoàn Kiếm, Hà Nội'),
            ('Nexus Vault Đà Nẵng',     '88 Bạch Đằng, Hải Châu, Đà Nẵng'),
            ('Nexus Vault Cần Thơ',     '5 Hòa Bình, Ninh Kiều, Cần Thơ'),
            ('Nexus Vault Hải Phòng',   '17 Lạch Tray, Ngô Quyền, Hải Phòng');
    END IF;

    -- Địa chỉ lấy hàng GHN (giống V20/V21): kho tạo ở trên sau khi migration đã chạy sẽ thiếu các cột này,
    -- khiến checkout báo "<kho> has no GHN pickup address configured" và không báo được phí ship.
    UPDATE catalog.warehouse w
    SET ghn_province = v.province, ghn_district = v.district, ghn_ward = v.ward,
        contact_phone = coalesce(w.contact_phone, '0900000000')
    FROM (VALUES
        ('Nexus Vault Hồ Chí Minh', 'Hồ Chí Minh', 'Quận 1',         'Phường Bến Nghé'),
        ('Nexus Vault Hà Nội',      'Hà Nội',      'Quận Hoàn Kiếm', 'Phường Tràng Tiền'),
        ('Nexus Vault Đà Nẵng',     'Đà Nẵng',     'Quận Hải Châu',  'Phường Hải Châu I'),
        ('Nexus Vault Cần Thơ',     'Cần Thơ',     'Quận Ninh Kiều', 'Phường Tân An'),
        ('Nexus Vault Hải Phòng',   'Hải Phòng',   'Quận Ngô Quyền', 'Phường Lạch Tray')
    ) AS v(name, province, district, ward)
    WHERE w.warehouse_name = v.name AND w.ghn_province IS NULL;

    -- v_cats[slot] = danh mục chuẩn của slot sản phẩm 1..5 bên dưới (ánh xạ giống V23_1):
    -- 1 đồng hồ, 2 trang sức, 3 tranh & điêu khắc, 4 phụ kiện/tư liệu xe, 5 bản thảo cổ.
    SELECT array_agg(c.category_id ORDER BY v.slot) INTO v_cats
      FROM (VALUES (1, 'Đồng hồ'), (2, 'Trang sức & đá quý'), (3, 'Tranh nghệ thuật'),
                   (4, 'Xe sưu tầm'), (5, 'Đồ cổ')) AS v(slot, category_name)
      JOIN catalog.category c ON c.category_name = v.category_name AND c.status = 'ACTIVE';
    SELECT array_agg(warehouse_id ORDER BY warehouse_id) INTO v_whs
      FROM (SELECT warehouse_id FROM catalog.warehouse ORDER BY warehouse_id LIMIT 5) s;
    IF cardinality(v_cats) IS DISTINCT FROM 5 OR v_whs IS NULL THEN
        RAISE EXCEPTION 'Thiếu danh mục chuẩn ACTIVE (Đồng hồ, Trang sức & đá quý, Tranh nghệ thuật, Xe sưu tầm, Đồ cổ) hoặc warehouse để gắn cho product.';
    END IF;

    -- ----------------------------------------------------------------
    -- 2. catalog: 5 product / tài khoản (+ 1 ảnh chính + 1 dòng inventory mỗi product)
    -- ----------------------------------------------------------------
    SELECT count(*) INTO gseq FROM catalog.product_image;    -- để xoay vòng ảnh 1..10 liên tục

    FOR ui IN 1..n LOOP
        SELECT count(*) INTO c FROM catalog.inventory WHERE user_id = v_users[ui];
        vr  := ((ui - 1) % 5) + 1;       -- biến thể tên sản phẩm
        cyc := (ui - 1) / 5;             -- >0 khi có nhiều hơn 5 tài khoản (thêm hậu tố cho khỏi trùng tên)

        FOR k IN (c + 1)..v_per_user LOOP
            SELECT s_name, s_brand, s_cond, s_descr, s_price INTO t
              FROM (VALUES
                -- slot 1: Đồng hồ
                (1,1,'Patek Philippe Ref. 5711/1A Nautilus Blue Dial','Patek Philippe','EXCELLENT','Thép không gỉ, mặt số xanh, kèm hộp và giấy tờ gốc.',2450000000),
                (1,2,'Rolex Cosmograph Daytona Ref. 6263 ''Big Red'' (1971)','Rolex','VERY_GOOD','Bản Daytona cổ, mặt số đỏ hiếm, bộ máy thủ công còn nguyên bản.',3200000000),
                (1,3,'Audemars Piguet Royal Oak Jumbo Ref. 15202ST','Audemars Piguet','EXCELLENT','Royal Oak Jumbo mỏng, mặt số Petite Tapisserie.',1980000000),
                (1,4,'Vacheron Constantin Overseas Perpetual Calendar','Vacheron Constantin','EXCELLENT','Lịch vạn niên, dây thép tích hợp, fullset.',1650000000),
                (1,5,'A. Lange & Söhne Lange 1 Ref. 191.032','A. Lange & Söhne','VERY_GOOD','Vàng hồng, mặt số bạc, cọc số lệch tâm đặc trưng.',1250000000),
                -- slot 2: Trang sức & đá quý
                (2,1,'Cartier Art Deco Emerald & Platinum Brooch, c. 1928','Cartier','VERY_GOOD','Trâm cài Art Deco bạch kim đính ngọc lục bảo, có thư giám định.',890000000),
                (2,2,'Van Cleef & Arpels Serti Mystérieux Sapphire Earrings','Van Cleef & Arpels','EXCELLENT','Hoa tai sapphire kỹ thuật Serti Mystérieux, kèm hộp gốc.',1420000000),
                (2,3,'Burmese Pigeon Blood Ruby Ring, 7.14 ct','Private Collection','EXCELLENT','Ruby Miến Điện không nung, màu huyết bồ câu, chứng nhận phòng lab.',2100000000),
                (2,4,'Bulgari Serpenti Tubogas Gold Bracelet-Watch','Bulgari','GOOD','Đồng hồ lắc tay Tubogas vàng 18K, có dấu hiệu sử dụng nhẹ.',320000000),
                (2,5,'Harry Winston Pear-Shaped Diamond Pendant, 5.02 ct','Harry Winston','EXCELLENT','Mặt dây kim cương hình giọt lê, nước D, độ tinh khiết VVS2.',1780000000),
                -- slot 3: Tranh nghệ thuật
                (3,1,'Alexander Calder Painted Sheet Metal Mobile (1961)','Alexander Calder','VERY_GOOD','Tác phẩm treo bằng kim loại sơn, có lịch sử sở hữu đầy đủ.',4200000000),
                (3,2,'Egon Schiele Portrait Study in Gouache (1914)','Egon Schiele','GOOD','Phác thảo chân dung bằng bột màu trên giấy, lồng khung bảo quản.',2750000000),
                (3,3,'Giacometti Atelier Bronze Standing Figure','Atelier Giacometti','VERY_GOOD','Tượng đồng dáng người đứng, đúc theo bản gốc của xưởng.',1900000000),
                (3,4,'Lucio Fontana ''Concetto Spaziale, Attese'' (1965)','Lucio Fontana','EXCELLENT','Tranh vải cắt đường rạch đặc trưng, có chứng nhận từ quỹ tác giả.',3600000000),
                (3,5,'Auguste Rodin Bronze Study, Posthumous Cast','Auguste Rodin','GOOD','Bản đúc đồng sau khi tác giả mất, có dấu xưởng đúc.',980000000),
                -- slot 4: Xe sưu tầm
                (4,1,'1963 Ferrari 250 GT Lusso Original Tool Roll & Handbook','Ferrari','VERY_GOOD','Bộ dụng cụ gốc kèm sổ tay hướng dẫn của xe.',480000000),
                (4,2,'1962 Maranello Monoposto Grand Prix Archive','Ferrari','GOOD','Tư liệu đua Grand Prix kèm ảnh và biên bản gốc.',860000000),
                (4,3,'Porsche 911 Carrera RS 2.7 Factory Brochure Set (1973)','Porsche','EXCELLENT','Bộ brochure xuất xưởng nguyên bản, giấy còn tốt.',210000000),
                (4,4,'Aston Martin DB5 Original Build Sheet & Keys','Aston Martin','VERY_GOOD','Phiếu sản xuất gốc và bộ chìa khoá của xe.',340000000),
                (4,5,'Bugatti Type 57 Brass Radiator Mascot','Bugatti','GOOD','Biểu tượng đầu xe bằng đồng thau, patina tự nhiên.',150000000),
                -- slot 5: Đồ cổ
                (5,1,'William Shakespeare First Folio Single Leaf (1623)','First Folio','GOOD','Một trang đơn của bản First Folio năm 1623, bảo quản chuyên nghiệp.',2300000000),
                (5,2,'Napoleon Bonaparte Signed Military Letter, 1805','Bonaparte','VERY_GOOD','Thư quân sự có chữ ký, kèm chứng nhận xác thực.',760000000),
                (5,3,'Isaac Newton Annotated Mathematical Manuscript Page','Isaac Newton','GOOD','Trang bản thảo toán học có ghi chú viết tay, nguồn gốc rõ ràng.',3100000000),
                (5,4,'Medieval Illuminated Book of Hours, c. 1450','Flemish Workshop','VERY_GOOD','Sách cầu nguyện trang trí thủ công, viền vàng lá.',1150000000),
                (5,5,'Colonial Land Grant Document, 1776','Colonial Archive','GOOD','Văn bản cấp đất thời thuộc địa, có dấu niêm phong.',95000000)
              ) AS tpl(s_slot, s_var, s_name, s_brand, s_cond, s_descr, s_price)
             WHERE tpl.s_slot = ((k - 1) % 5) + 1 AND tpl.s_var = vr;

            pname := t.s_name || CASE WHEN cyc > 0 THEN ' (Lot ' || (cyc + 1) || ')' ELSE '' END;

            -- Sản phẩm sẽ lên sàn đấu giá (xem mục 5) luôn ACTIVE; còn lại xen kẽ ACTIVE/DRAFT/INACTIVE
            IF ui = ((k - 1) % n) + 1 THEN
                pstatus := 'ACTIVE';
            ELSE
                pstatus := CASE (ui * 3 + k) % 5 WHEN 0 THEN 'DRAFT' WHEN 1 THEN 'INACTIVE' ELSE 'ACTIVE' END;
            END IF;

            INSERT INTO catalog.product (category_id, product_name, product_condition, product_branch,
                                         description, price, status, review_status, sales_channel, created_at)
            VALUES (v_cats[((k - 1) % 5) + 1], pname, t.s_cond, t.s_brand,
                    t.s_descr, t.s_price, pstatus, 'APPROVED', 'CONSIGNMENT',
                    now() - ((k * 2 + ui) * interval '1 day'))
            RETURNING product_id INTO pid;

            gseq := gseq + 1;
            INSERT INTO catalog.product_image (product_id, image_url, is_primary, display_order)
            VALUES (pid, v_image_base || '/' || (((gseq - 1) % v_image_count) + 1) || '.png', TRUE, 0);

            INSERT INTO catalog.inventory (user_id, warehouse_id, product_id, sku,
                                           reserved_quantity, total_quantity, unavailable_quantity)
            VALUES (v_users[ui], v_whs[((gseq - 1) % cardinality(v_whs)) + 1], pid,
                    'NX-' || lpad(pid::text, 5, '0'), 0, 1, 0);
        END LOOP;
    END LOOP;

    -- ----------------------------------------------------------------
    -- 3. auction: campaigns, discount_codes ; trading: campaigns_product
    -- ----------------------------------------------------------------
    IF NOT EXISTS (SELECT 1 FROM auction.campaigns) THEN
        INSERT INTO auction.campaigns (name, start_date, end_date, description, status) VALUES
            ('Nexus Grand Opening',         now() - interval '10 days', now() + interval '20 days', 'Chiến dịch khai trương sàn Nexus.',               'ACTIVE'),
            ('Autumn Horology Week',        now() - interval '3 days',  now() + interval '11 days', 'Tuần lễ đồng hồ mùa thu.',                         'ACTIVE'),
            ('Winter Jewels Preview',       now() + interval '14 days', now() + interval '44 days', 'Giới thiệu trước bộ sưu tập trang sức mùa đông.',  'SCHEDULED'),
            ('Summer Art Salon',            now() - interval '90 days', now() - interval '60 days', 'Triển lãm nghệ thuật mùa hè (đã kết thúc).',        'ENDED'),
            ('Collectors Draft Campaign',   now() + interval '30 days', now() + interval '60 days', 'Chiến dịch dành cho nhà sưu tập (bản nháp).',      'DRAFT');
    END IF;
    SELECT array_agg(campaigns_id ORDER BY campaigns_id) INTO v_camps
      FROM (SELECT campaigns_id FROM auction.campaigns ORDER BY campaigns_id LIMIT 5) s;

    IF NOT EXISTS (SELECT 1 FROM auction.discount_codes) AND v_camps IS NOT NULL THEN
        INSERT INTO auction.discount_codes (campaigns_id, discount_name, code, discount_value, discount_type,
                                            min_order_amount, max_discount_amount, start_date, end_date,
                                            status, usage_limit) VALUES
            (v_camps[((1 - 1) % cardinality(v_camps)) + 1], 'Giảm 10% khai trương',     'NEXUS10',     10,       'PERCENT', 50000000,  20000000, now() - interval '10 days', now() + interval '20 days', 'ACTIVE',   100),
            (v_camps[((2 - 1) % cardinality(v_camps)) + 1], 'Giảm 500K khách mới',      'WELCOME500K', 500000,   'FIXED',   10000000,  NULL,     now() - interval '3 days',  now() + interval '11 days', 'ACTIVE',   500),
            (v_camps[((3 - 1) % cardinality(v_camps)) + 1], 'Giảm 15% tuần đồng hồ',    'HORO15',      15,       'PERCENT', 100000000, 50000000, now() - interval '3 days',  now() + interval '11 days', 'ACTIVE',   50),
            (v_camps[((4 - 1) % cardinality(v_camps)) + 1], 'Giảm 5 triệu trang sức',   'JEWEL5M',     5000000,  'FIXED',   200000000, NULL,     now() + interval '14 days', now() + interval '44 days', 'INACTIVE', 30),
            (v_camps[((5 - 1) % cardinality(v_camps)) + 1], 'Giảm 20% (đã hết hạn)',    'EXPIRED20',   20,       'PERCENT', 20000000,  30000000, now() - interval '90 days', now() - interval '60 days', 'EXPIRED',  20);
    END IF;
    SELECT array_agg(discount_id ORDER BY discount_id) INTO v_discs
      FROM (SELECT discount_id FROM auction.discount_codes ORDER BY discount_id LIMIT 5) s;

    SELECT array_agg(product_id ORDER BY product_id) INTO v_prods
      FROM (SELECT product_id FROM catalog.product ORDER BY product_id LIMIT 5) s;

    IF NOT EXISTS (SELECT 1 FROM trading.campaigns_product) AND v_camps IS NOT NULL AND v_prods IS NOT NULL THEN
        INSERT INTO trading.campaigns_product (campaigns_id, product_id, discount_percent, discount_amount, max_quantity, status)
        SELECT v_camps[((g - 1) % cardinality(v_camps)) + 1],
               v_prods[((g - 1) % cardinality(v_prods)) + 1],
               (ARRAY[10, 15, NULL, 5, NULL])[g]::numeric,
               (ARRAY[NULL, NULL, 5000000, NULL, 2000000])[g]::numeric,
               (ARRAY[1, 1, 2, 1, 3])[g],
               (ARRAY['ACTIVE','ACTIVE','ACTIVE','INACTIVE','ACTIVE'])[g]
          FROM generate_series(1, 5) AS g;
    END IF;

    -- ----------------------------------------------------------------
    -- 4. auction: auction, auction_deposit ; trading: bid, auto_bid ; commerce: wallet, wallet_transaction
    --    Phiên 1,2 = ACTIVE | 3 = SCHEDULED | 4,5 = ENDED (có người thắng)
    -- ----------------------------------------------------------------
    IF NOT EXISTS (SELECT 1 FROM auction.auction) THEN
        FOR i IN 1..5 LOOP
            -- sản phẩm thứ i của tài khoản ((i-1) mod n)+1 -> các phiên trải đều giữa các seller
            SELECT inv.product_id INTO pid FROM catalog.inventory inv
             WHERE inv.user_id = v_users[((i - 1) % n) + 1]
             ORDER BY inv.product_id OFFSET (i - 1) LIMIT 1;
            IF pid IS NULL THEN
                SELECT p.product_id INTO pid FROM catalog.product p ORDER BY p.product_id OFFSET (i - 1) LIMIT 1;
            END IF;
            IF pid IS NULL THEN
                RAISE EXCEPTION 'Không đủ product để tạo 5 phiên đấu giá.';
            END IF;
            v_aprod[i] := pid;
            v_bidder[i] := v_users[(i % m) + 1];          -- người đặt giá: khác seller khi có >= 2 tài khoản

            SELECT price INTO pr FROM catalog.product WHERE product_id = pid;
            v_start[i] := GREATEST(1000000, floor(pr * 0.60 / 1000000) * 1000000);
            v_inc[i]   := GREATEST(1000000, floor(pr * 0.02 / 1000000) * 1000000);
            v_dep[i]   := GREATEST(5000000, round(v_start[i] * 0.10, -6));

            v_st := CASE i WHEN 1 THEN now() - interval '2 days'  WHEN 2 THEN now() - interval '5 days'
                           WHEN 3 THEN now() + interval '2 days'  WHEN 4 THEN now() - interval '9 days'
                           ELSE now() - interval '6 days' END;
            v_en := CASE i WHEN 1 THEN now() + interval '3 days'  WHEN 2 THEN now() + interval '6 hours'
                           WHEN 3 THEN now() + interval '7 days'  WHEN 4 THEN now() - interval '2 days'
                           ELSE now() - interval '3 hours' END;
            v_status := CASE i WHEN 1 THEN 'ACTIVE' WHEN 2 THEN 'ACTIVE' WHEN 3 THEN 'SCHEDULED' ELSE 'ENDED' END;

            INSERT INTO auction.auction (product_id, start_time, end_time, bid_increment, start_price,
                                         spot_price, status, created_at)
            VALUES (pid, v_st, v_en, v_inc[i], v_start[i], pr, v_status, v_st - interval '1 day')
            RETURNING auction_id INTO new_id;
            v_aid[i] := new_id;
        END LOOP;

        UPDATE catalog.product   SET status = 'ACTIVE' WHERE product_id = ANY (v_aprod) AND status <> 'ACTIVE';
        -- Không đặt reserved_quantity ở đây: app chỉ giữ hàng khi tạo đơn (CheckoutRepository.orderItem).

        -- 5 bid (VALID)
        INSERT INTO trading.bid (user_id, auction_id, bid_amount, bid_time, status) VALUES
            (v_bidder[1], v_aid[1], v_start[1] + 1 * v_inc[1], now() - interval '30 hours', 'VALID'),
            (v_bidder[2], v_aid[2], v_start[2] + 1 * v_inc[2], now() - interval '1 day',    'VALID'),
            (v_bidder[4], v_aid[4], v_start[4] + 3 * v_inc[4], now() - interval '2 days 10 minutes', 'VALID'),
            (v_bidder[5], v_aid[5], v_start[5] + 2 * v_inc[5], now() - interval '3 hours 40 minutes', 'VALID'),
            (v_bidder[1], v_aid[1], v_start[1] + 2 * v_inc[1], now() - interval '2 hours',  'VALID');

        -- chốt phiên đã kết thúc (khớp AuctionCloseService)
        UPDATE auction.auction SET winner_id = v_bidder[4], hammer_price = v_start[4] + 3 * v_inc[4],
               closed_at = end_time + interval '3 seconds' WHERE auction_id = v_aid[4];
        UPDATE auction.auction SET winner_id = v_bidder[5], hammer_price = v_start[5] + 2 * v_inc[5],
               closed_at = end_time + interval '3 seconds' WHERE auction_id = v_aid[5];

        -- 5 tiền cọc: LOCKED (phiên đang chạy) / PENDING (sắp diễn ra) / HELD (người thắng)
        INSERT INTO auction.auction_deposit (auction_id, user_id, required_amount, status, paid_at, refunded_at) VALUES
            (v_aid[1], v_bidder[1], v_dep[1], 'LOCKED',  now() - interval '2 days', NULL),
            (v_aid[2], v_bidder[2], v_dep[2], 'LOCKED',  now() - interval '5 days', NULL),
            (v_aid[3], v_bidder[3], v_dep[3], 'PENDING', NULL,                      NULL),
            (v_aid[4], v_bidder[4], v_dep[4], 'HELD',    now() - interval '9 days', NULL),
            (v_aid[5], v_bidder[5], v_dep[5], 'HELD',    now() - interval '6 days', NULL);

        -- 5 auto-bid (đủ 4 trạng thái trong CHECK)
        INSERT INTO trading.auto_bid (user_id, auction_id, max_bid_amount, bid_increment, status, created_at, updated_at) VALUES
            (v_bidder[1], v_aid[1], v_start[1] + 8 * v_inc[1], v_inc[1], 'ACTIVE',         now() - interval '2 days',  now() - interval '2 hours'),
            (v_bidder[2], v_aid[2], v_start[2] + 1 * v_inc[2], v_inc[2], 'LIMIT_EXCEEDED', now() - interval '4 days',  now() - interval '1 day'),
            (v_bidder[3], v_aid[3], v_start[3] + 5 * v_inc[3], v_inc[3], 'DEACTIVATED',    now() - interval '1 day',   now() - interval '12 hours'),
            (v_bidder[4], v_aid[4], v_start[4] + 6 * v_inc[4], v_inc[4], 'ENDED',          now() - interval '8 days',  now() - interval '2 days'),
            (v_bidder[5], v_aid[5], v_start[5] + 4 * v_inc[5], v_inc[5], 'ENDED',          now() - interval '5 days',  now() - interval '3 hours');

        -- ví cho (tối đa) 5 tài khoản đầu; held_balance = tổng cọc LOCKED/HELD của chính user đó
        IF NOT EXISTS (SELECT 1 FROM commerce.wallet) THEN
            INSERT INTO commerce.wallet (user_id, balance, held_balance, currency, status)
            SELECT u.uid, 3000000000,
                   COALESCE((SELECT sum(d.required_amount) FROM auction.auction_deposit d
                              WHERE d.user_id = u.uid AND d.status IN ('LOCKED', 'HELD')), 0),
                   'VND', 'ACTIVE'
              FROM unnest(v_users[1:m]) AS u(uid);
        END IF;
    END IF;

    -- wallet_transaction: 5 dòng gắn vào các ví đang có
    IF NOT EXISTS (SELECT 1 FROM commerce.wallet_transaction) THEN
        SELECT array_agg(wallet_id ORDER BY wallet_id) INTO v_wal
          FROM (SELECT wallet_id FROM commerce.wallet ORDER BY wallet_id LIMIT 5) s;
        IF v_wal IS NOT NULL THEN
            INSERT INTO commerce.wallet_transaction (wallet_id, transaction_type, amount, status) VALUES
                (v_wal[((1 - 1) % cardinality(v_wal)) + 1], 'TOPUP',          3000000000, 'SUCCESS'),
                (v_wal[((2 - 1) % cardinality(v_wal)) + 1], 'DEPOSIT_LOCK',     30000000, 'SUCCESS'),
                (v_wal[((3 - 1) % cardinality(v_wal)) + 1], 'DEPOSIT_LOCK',     50000000, 'SUCCESS'),
                (v_wal[((4 - 1) % cardinality(v_wal)) + 1], 'DEPOSIT_REFUND',   20000000, 'SUCCESS'),
                (v_wal[((5 - 1) % cardinality(v_wal)) + 1], 'WITHDRAW',        100000000, 'PENDING');
        END IF;
    END IF;

    -- ----------------------------------------------------------------
    -- 5. commerce: payment_method, cart, cart_product
    -- ----------------------------------------------------------------
    IF NOT EXISTS (SELECT 1 FROM commerce.payment_method) THEN
        INSERT INTO commerce.payment_method (method_name, provider_code, status) VALUES
            ('VNPay',            'VNPAY',  'ACTIVE'),
            ('MoMo',             'MOMO',   'ACTIVE'),
            ('Ví Nexus',         'WALLET', 'ACTIVE'),
            ('Chuyển khoản',     'BANK',   'ACTIVE'),
            ('Thanh toán COD',   'COD',    'ACTIVE');
    END IF;
    SELECT array_agg(method_id ORDER BY method_id) INTO v_pms
      FROM (SELECT method_id FROM commerce.payment_method ORDER BY method_id LIMIT 5) s;

    -- phiên đã kết thúc có người thắng (mới nhất trước) và phiên đang chạy
    SELECT array_agg(auction_id ORDER BY auction_id DESC) INTO v_ended
      FROM (SELECT auction_id FROM auction.auction
             WHERE status = 'ENDED' AND winner_id IS NOT NULL ORDER BY auction_id DESC LIMIT 2) s;
    SELECT array_agg(auction_id ORDER BY auction_id) INTO v_act
      FROM (SELECT auction_id FROM auction.auction WHERE status = 'ACTIVE' ORDER BY auction_id LIMIT 2) s;

    IF NOT EXISTS (SELECT 1 FROM commerce.cart) THEN
        SELECT winner_id INTO w1 FROM auction.auction WHERE auction_id = v_ended[1];
        SELECT winner_id INTO w2 FROM auction.auction WHERE auction_id = v_ended[2];
        FOR i IN 1..5 LOOP
            cart_user := CASE i WHEN 1 THEN COALESCE(w1, v_users[1])
                                WHEN 2 THEN COALESCE(w2, v_users[(1 % n) + 1])
                                ELSE v_users[((i - 1) % n) + 1] END;
            INSERT INTO commerce.cart (user_id, session_id) VALUES (cart_user, NULL)
            RETURNING cart_id INTO pid;
            v_cart[i] := pid;
        END LOOP;

        -- 1) lot đã thắng, chưa thanh toán (AVAILABLE trong cửa sổ 24h)
        INSERT INTO trading.cart_product (cart_id, product_id, auction_id, quantity, unit_price, is_selected)
        SELECT v_cart[1], a.product_id, a.auction_id, 1, COALESCE(a.hammer_price, a.start_price), TRUE
          FROM auction.auction a WHERE a.auction_id = v_ended[1];
        -- 2) lot đã thắng từ trước (đã quá hạn / đã có đơn)
        INSERT INTO trading.cart_product (cart_id, product_id, auction_id, quantity, unit_price, is_selected)
        SELECT v_cart[2], a.product_id, a.auction_id, 1, COALESCE(a.hammer_price, a.start_price), TRUE
          FROM auction.auction a WHERE a.auction_id = v_ended[2];
        -- 3,4) lot đang chạy (chưa thắng nên chưa mua được)
        INSERT INTO trading.cart_product (cart_id, product_id, auction_id, quantity, unit_price, is_selected)
        SELECT v_cart[3], a.product_id, a.auction_id, 1,
               COALESCE((SELECT max(b.bid_amount) FROM trading.bid b WHERE b.auction_id = a.auction_id AND b.status = 'VALID'), a.start_price),
               FALSE
          FROM auction.auction a WHERE a.auction_id = v_act[1];
        INSERT INTO trading.cart_product (cart_id, product_id, auction_id, quantity, unit_price, is_selected)
        SELECT v_cart[4], a.product_id, a.auction_id, 1,
               COALESCE((SELECT max(b.bid_amount) FROM trading.bid b WHERE b.auction_id = a.auction_id AND b.status = 'VALID'), a.start_price),
               FALSE
          FROM auction.auction a WHERE a.auction_id = v_act[2];
        -- 5) dòng cũ không gắn phiên đấu giá (legacy, auction_id = NULL)
        INSERT INTO trading.cart_product (cart_id, product_id, auction_id, quantity, unit_price, is_selected)
        SELECT v_cart[5], p.product_id, NULL, 1, p.price, FALSE
          FROM catalog.product p ORDER BY p.product_id DESC LIMIT 1;
    END IF;

    -- ----------------------------------------------------------------
    -- 6. commerce: orders, payment, payment_transaction, refund ; trading: order_product ; logistics: shipment
    --    (cần ít nhất 1 dòng identity.user_address)
    -- ----------------------------------------------------------------
    IF NOT EXISTS (SELECT 1 FROM commerce.orders) THEN
        IF NOT EXISTS (SELECT 1 FROM identity.user_address) THEN
            RAISE NOTICE 'BỎ QUA nhóm đơn hàng: identity.user_address chưa có địa chỉ nào. '
                         'Hãy thêm địa chỉ giao hàng cho 1 tài khoản (trang Profile) rồi chạy lại file seed.';
        ELSE
            -- product chưa lên sàn để làm đơn 2..5 (nếu hết thì dùng lại product bất kỳ đang ACTIVE)
            SELECT array_agg(product_id ORDER BY product_id) INTO v_free FROM (
                SELECT product_id FROM catalog.product
                 WHERE status = 'ACTIVE' AND product_id NOT IN (SELECT product_id FROM auction.auction)
                 ORDER BY product_id LIMIT 8) s;
            IF v_free IS NULL THEN
                SELECT array_agg(product_id ORDER BY product_id) INTO v_free FROM (
                    SELECT product_id FROM catalog.product WHERE status = 'ACTIVE' ORDER BY product_id LIMIT 8) s;
            END IF;

            FOR o IN 1..5 LOOP
                -- đơn 1 = lot đã thắng (v_ended[2]); các đơn còn lại = mua product của seller khác
                IF o = 1 AND v_ended[2] IS NOT NULL THEN
                    SELECT a.product_id, COALESCE(a.hammer_price, a.start_price), a.winner_id
                      INTO pid, unit_price, buyer FROM auction.auction a WHERE a.auction_id = v_ended[2];
                ELSE
                    pid := v_free[((o - 1) % cardinality(v_free)) + 1];
                    SELECT price INTO unit_price FROM catalog.product WHERE product_id = pid;
                    SELECT user_id INTO owner_id FROM catalog.inventory WHERE product_id = pid ORDER BY inventory_id LIMIT 1;
                    buyer := v_users[(COALESCE(array_position(v_users, owner_id), 0) % n) + 1];
                END IF;

                SELECT address_id INTO addr FROM identity.user_address WHERE user_id = buyer
                 ORDER BY is_default DESC, address_id LIMIT 1;
                IF addr IS NULL THEN
                    SELECT address_id INTO addr FROM identity.user_address ORDER BY address_id LIMIT 1;
                END IF;

                disc := CASE WHEN o = 1 THEN LEAST(round(unit_price * 0.10), 20000000) ELSE 0 END;  -- NEXUS10
                ship := 500000 + 250000 * (o - 1);
                tax  := round((unit_price - disc) * 0.08);
                total := unit_price - disc + ship + tax;

                INSERT INTO commerce.orders (user_id, discount_id, address_id, order_time, order_status,
                                             payment_deadline, shipping_fee, tax, subtotal_amount, total_amount)
                VALUES (buyer, CASE WHEN o = 1 THEN v_discs[1] ELSE NULL END, addr,
                        now() - o_age[o], o_status[o], now() - o_age[o] + interval '3 days',
                        ship, tax, unit_price, total)
                RETURNING order_id INTO new_id;
                v_ord[o] := new_id;

                INSERT INTO trading.order_product (order_id, product_id, quantity, unit_price)
                VALUES (v_ord[o], pid, 1, unit_price);

                INSERT INTO commerce.payment (order_id, method_id, amount, currency, status, created_at, paid_at)
                VALUES (v_ord[o], v_pms[((p_method[o] - 1) % cardinality(v_pms)) + 1], total, 'VND', p_status[o],
                        now() - o_age[o],
                        CASE WHEN p_status[o] = 'PENDING' THEN NULL ELSE now() - o_age[o] + interval '10 minutes' END)
                RETURNING payment_id INTO new_id;
                v_pay[o] := new_id;

                SELECT warehouse_id INTO wh FROM catalog.inventory WHERE product_id = pid ORDER BY inventory_id LIMIT 1;
                INSERT INTO logistics.shipment (order_id, warehouse_id, carrier_name, tracking_number, shipping_fee,
                                                weight, cod_amount, status, estimated_delivery_date,
                                                shipped_at, delivered_at, failed_reason, created_at, updated_at)
                VALUES (v_ord[o], COALESCE(wh, v_whs[1]), s_carrier[o],
                        'NX' || to_char(now(), 'YYMMDD') || lpad(o::text, 4, '0'), ship,
                        s_weight[o], CASE WHEN o = 4 THEN total ELSE 0 END, s_status[o],
                        (now() - o_age[o])::date + 5,
                        CASE WHEN s_status[o] IN ('IN_TRANSIT', 'DELIVERED') THEN now() - o_age[o] + interval '1 day' END,
                        CASE WHEN s_status[o] = 'DELIVERED' THEN now() - o_age[o] + interval '4 days' END,
                        CASE WHEN s_status[o] = 'FAILED' THEN 'Người mua huỷ đơn trước khi lấy hàng' END,
                        now() - o_age[o], now() - o_age[o] + interval '1 day');
            END LOOP;

            -- 5 giao dịch cổng thanh toán (đơn 4 là COD nên không có giao dịch cổng)
            INSERT INTO commerce.payment_transaction (payment_id, gateway_txn_ref, txn_type, response_code, response_message, created_at)
            SELECT v_pay[x.pidx], x.ref || lpad(v_pay[x.pidx]::text, 8, '0'), x.typ, '00', x.msg, now() - o_age[x.pidx] + x.dlt
              FROM (VALUES (1, 'VNP', 'CHARGE', 'Giao dịch thành công',      interval '10 minutes'),
                           (2, 'MOM', 'CHARGE', 'Giao dịch thành công',      interval '10 minutes'),
                           (3, 'BNK', 'CHARGE', 'Chuyển khoản đã đối soát',  interval '30 minutes'),
                           (5, 'WLT', 'CHARGE', 'Trừ tiền ví thành công',    interval '10 minutes'),
                           (5, 'WLT', 'REFUND', 'Hoàn tiền về ví thành công', interval '2 days')) AS x(pidx, ref, typ, msg, dlt);

            -- 5 yêu cầu hoàn tiền (nhiều trạng thái)
            INSERT INTO commerce.refund (payment_id, amount, reason, status, created_at) VALUES
                (v_pay[5], (SELECT amount FROM commerce.payment WHERE payment_id = v_pay[5]),
                    'Người mua huỷ đơn trước khi giao',        'COMPLETED', now() - interval '6 days'),
                (v_pay[3], (SELECT round(amount * 0.10) FROM commerce.payment WHERE payment_id = v_pay[3]),
                    'Sản phẩm không đúng mô tả',               'PENDING',   now() - interval '1 day'),
                (v_pay[2], (SELECT round(amount * 0.05) FROM commerce.payment WHERE payment_id = v_pay[2]),
                    'Yêu cầu hoàn tiền quá thời hạn đổi trả',  'REJECTED',  now() - interval '3 days'),
                (v_pay[1], (SELECT round(amount * 0.05) FROM commerce.payment WHERE payment_id = v_pay[1]),
                    'Hộp đóng gói bị móp khi vận chuyển',      'APPROVED',  now() - interval '12 hours'),
                (v_pay[3], (SELECT round(amount * 0.03) FROM commerce.payment WHERE payment_id = v_pay[3]),
                    'Phí bảo hiểm vận chuyển tính dư',         'COMPLETED', now() - interval '5 days');
        END IF;
    END IF;

    RAISE NOTICE 'Seed xong. users=%, category=%, warehouse=%, product=%, product_image=%, inventory=%, campaigns=%, discount_codes=%, campaigns_product=%, auction=%, auction_deposit=%, bid=%, auto_bid=%, wallet=%, wallet_transaction=%, payment_method=%, cart=%, cart_product=%, orders=%, order_product=%, payment=%, payment_transaction=%, refund=%, shipment=%',
        n,
        (SELECT count(*) FROM catalog.category),         (SELECT count(*) FROM catalog.warehouse),
        (SELECT count(*) FROM catalog.product),          (SELECT count(*) FROM catalog.product_image),
        (SELECT count(*) FROM catalog.inventory),        (SELECT count(*) FROM auction.campaigns),
        (SELECT count(*) FROM auction.discount_codes),   (SELECT count(*) FROM trading.campaigns_product),
        (SELECT count(*) FROM auction.auction),          (SELECT count(*) FROM auction.auction_deposit),
        (SELECT count(*) FROM trading.bid),              (SELECT count(*) FROM trading.auto_bid),
        (SELECT count(*) FROM commerce.wallet),          (SELECT count(*) FROM commerce.wallet_transaction),
        (SELECT count(*) FROM commerce.payment_method),  (SELECT count(*) FROM commerce.cart),
        (SELECT count(*) FROM trading.cart_product),     (SELECT count(*) FROM commerce.orders),
        (SELECT count(*) FROM trading.order_product),    (SELECT count(*) FROM commerce.payment),
        (SELECT count(*) FROM commerce.payment_transaction), (SELECT count(*) FROM commerce.refund),
        (SELECT count(*) FROM logistics.shipment);
END
$seed$;
