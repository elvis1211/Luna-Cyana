-- =====================================================================
-- SEED BỔ SUNG: 10 phiên ACTIVE + 10 phiên SCHEDULED (upcoming) — thời gian dài ~10 ngày
-- Mục đích: test carousel "Featured" (top 5 giá bid cao nhất) ở trang Buyer Home
--           và mục "Curated Auction Sessions".
-- =====================================================================
-- CÁCH CHẠY (SAU KHI đã chạy seed_data_with_identity.sql — cần có buyer/seller, category, warehouse):
--   docker exec -i nexus-postgres psql -U postgres -d Nexus < seed_featured_carousel.sql
--   (hoặc mở file này bằng DBeaver / pgAdmin rồi chạy cả file)
--
-- QUY ƯỚC
--   * Tạo 20 product mới (ACTIVE) + 1 ảnh chính + 1 dòng inventory (SKU 'FC-001'..'FC-020') thuộc seller@gmail.com.
--   * Phiên 1..10  = ACTIVE   : bắt đầu cách đây ~2 ngày, kết thúc sau ~8.5 – 10 ngày. Có 1–4 bid VALID của buyer@gmail.com
--                               nên current_price = bid cao nhất (khác giá khởi điểm).
--   * Phiên 11..20 = SCHEDULED: bắt đầu sau 1, 2, ... 10 ngày, mỗi phiên kéo dài 10 ngày. Chưa có bid.
--   * KHÔNG tạo auction_deposit / auto_bid / thay đổi ví -> không làm lệch held_balance của seed gốc.
--   * Chạy lại an toàn: nếu đã có SKU 'FC-%' thì bỏ qua và báo NOTICE. Muốn xoá để seed lại: xem mục DỌN DẸP cuối file.
--
-- ẢNH: giống seed gốc, URL = v_image_base || '/' || <1..10> || '.png'. Sửa v_image_base nếu thư mục ảnh khác.
-- =====================================================================

BEGIN;

DO $seed$
DECLARE
    -- ===================== CẤU HÌNH =====================
    v_image_base  text := '/images';   -- <<< SỬA Ở ĐÂY: thư mục chứa 1.png .. 10.png (khớp seed gốc)
    v_image_count int  := 10;          -- số ảnh có sẵn
    v_days        int  := 10;          -- độ dài mỗi phiên (ngày)
    -- ====================================================

    v_seller bigint;  v_buyer bigint;
    v_cat    bigint;    v_whs bigint[];
    t record;
    pid bigint;  aid bigint;
    gseq int;  nbids int;  k int;
    v_start numeric;  v_inc numeric;
    v_st timestamptz;  v_en timestamptz;
    v_status text;
BEGIN
    IF EXISTS (SELECT 1 FROM catalog.inventory WHERE sku LIKE 'FC-%') THEN
        RAISE NOTICE 'Đã có dữ liệu FC-* (seed_featured_carousel) -> bỏ qua. Xoá bằng mục DỌN DẸP cuối file nếu muốn seed lại.';
        RETURN;
    END IF;

    SELECT user_id INTO v_seller FROM identity.users WHERE user_mail = 'seller@gmail.com';
    SELECT user_id INTO v_buyer  FROM identity.users WHERE user_mail = 'buyer@gmail.com';
    IF v_seller IS NULL OR v_buyer IS NULL THEN
        RAISE EXCEPTION 'Thiếu buyer@gmail.com / seller@gmail.com: hãy chạy seed_data_with_identity.sql trước.';
    END IF;

    SELECT array_agg(warehouse_id ORDER BY warehouse_id) INTO v_whs
      FROM (SELECT warehouse_id FROM catalog.warehouse ORDER BY warehouse_id LIMIT 5) s;
    IF v_whs IS NULL THEN
        RAISE EXCEPTION 'Thiếu warehouse: hãy chạy seed_data_with_identity.sql trước.';
    END IF;

    SELECT count(*) INTO gseq FROM catalog.product_image;   -- xoay vòng ảnh 1..10 tiếp nối seed gốc

    FOR t IN
        SELECT * FROM (VALUES
            -- ===== 10 phiên ACTIVE (n = 1..10), giá niêm yết giảm dần =====
            ( 1, 'Patek Philippe Ref. 5270P Perpetual Calendar Chronograph', 'Patek Philippe',   'EXCELLENT', 'Bạch kim, lịch vạn niên chronograph, fullset hộp và giấy tờ gốc.',                     5200000000, 'Đồng hồ'),
            ( 2, 'Pablo Picasso ''Tête de Femme'' Gouache (1938)',            'Pablo Picasso',    'VERY_GOOD', 'Tranh bột màu trên giấy, có chứng nhận từ quỹ tác giả và lịch sử sở hữu.',            4800000000, 'Tranh nghệ thuật'),
            ( 3, 'Richard Mille RM 011 Felipe Massa Flyback Chronograph',      'Richard Mille',    'EXCELLENT', 'Vỏ titanium và carbon, flyback chronograph, số sê-ri giới hạn.',                      3900000000, 'Đồng hồ'),
            ( 4, 'Rolex Daytona ''Paul Newman'' Ref. 6239 (1968)',             'Rolex',            'VERY_GOOD', 'Mặt số exotic nguyên bản, bộ máy thủ công, có thư giám định.',                         3500000000, 'Đồng hồ'),
            ( 5, 'Graff Vivid Yellow Diamond Necklace, 12.50 ct',              'Graff',            'EXCELLENT', 'Dây chuyền kim cương vàng Fancy Vivid, chứng nhận GIA.',                                3100000000, 'Trang sức & đá quý'),
            ( 6, 'Andy Warhol ''Campbell''s Soup I'' Screenprint (1968)',      'Andy Warhol',      'GOOD',      'Tranh lụa in từ bộ 10 tác phẩm, có dấu của nhà xuất bản.',                              2600000000, 'Tranh nghệ thuật'),
            ( 7, '1955 Mercedes-Benz 300 SL Gullwing Factory Archive',         'Mercedes-Benz',    'VERY_GOOD', 'Hồ sơ xuất xưởng, ảnh và phiếu sản xuất gốc của xe 300 SL Gullwing.',                   2200000000, 'Xe sưu tầm'),
            ( 8, 'Franz Kafka Handwritten Letter to Milena (1920)',            'Franz Kafka',      'GOOD',      'Thư tay hai trang, kèm xác thực của nhà lưu trữ bản thảo.',                            1700000000, 'Đồ cổ'),
            ( 9, 'Cartier Panthère Onyx & Emerald Clip Brooch',                'Cartier',          'EXCELLENT', 'Trâm cài báo đen onyx, mắt ngọc lục bảo, vàng trắng 18K.',                             1200000000, 'Trang sức & đá quý'),
            (10, 'Omega Speedmaster ''Moonwatch'' Ref. 105.012 (1967)',        'Omega',            'GOOD',      'Speedmaster đời đầu, bộ máy cal. 321, mặt số còn patina đẹp.',                           640000000, 'Đồng hồ'),
            -- ===== 10 phiên SCHEDULED / upcoming (n = 11..20) =====
            (11, 'Vacheron Constantin Tour de l''Île (2005)',                  'Vacheron Constantin','EXCELLENT','Phiên bản kỷ niệm 250 năm, 16 chức năng phức tạp, chỉ 7 chiếc.',                     4500000000, 'Đồng hồ'),
            (12, 'Claude Monet ''Waterlilies'' Oil Study (1915)',              'Claude Monet',     'VERY_GOOD', 'Tranh sơn dầu phác thảo bố cục hoa súng, nguồn gốc rõ ràng.',                         3800000000, 'Tranh nghệ thuật'),
            (13, 'Patek Philippe Ref. 1518 Steel Perpetual Chronograph',       'Patek Philippe',   'GOOD',      'Bản thép cực hiếm, lịch vạn niên chronograph đầu tiên trên thế giới.',                  3300000000, 'Đồng hồ'),
            (14, 'Van Cleef & Arpels Zip Necklace in Diamonds',                'Van Cleef & Arpels','EXCELLENT','Dây chuyền khoá kéo biến hình thành vòng tay, đính kim cương.',                      1450000000, 'Trang sức & đá quý'),
            (15, '1964 Aston Martin DB5 Works Technical Drawings Archive',     'Aston Martin',     'VERY_GOOD', 'Bộ bản vẽ kỹ thuật gốc của xưởng Newport Pagnell.',                                     520000000, 'Xe sưu tầm'),
            (16, 'Galileo Galilei Letter on Sunspots, 1612 (Period Copy)',     'Galileo Galilei',  'GOOD',      'Bản sao cùng thời kỳ của thư về vết đen Mặt Trời, bảo quản chuyên nghiệp.',            2900000000, 'Đồ cổ'),
            (17, 'Jaeger-LeCoultre Reverso Grande Complication à Triptyque',   'Jaeger-LeCoultre', 'EXCELLENT', 'Ba mặt số, lịch vạn niên và tourbillon, vàng hồng 18K.',                                980000000, 'Đồng hồ'),
            (18, 'Jean-Michel Basquiat ''Untitled'' Oil Stick Drawing (1982)', 'Jean-Michel Basquiat','VERY_GOOD','Bản vẽ sáp dầu trên giấy, có chứng nhận Authentication Committee.',                  3400000000, 'Tranh nghệ thuật'),
            (19, 'Tiffany & Co. Fancy Intense Blue Diamond Ring, 4.06 ct',     'Tiffany & Co.',    'EXCELLENT', 'Nhẫn kim cương xanh Fancy Intense, chế tác bạch kim, kèm hộp xanh Tiffany.',            2700000000, 'Trang sức & đá quý'),
            (20, 'Lamborghini Miura SV Original Press Kit & Build Sheet (1971)','Lamborghini',     'GOOD',      'Bộ hồ sơ báo chí và phiếu sản xuất nguyên bản của Miura SV.',                            310000000, 'Xe sưu tầm')
        ) AS v(n, p_name, p_brand, p_cond, p_descr, p_price, p_category)
        ORDER BY n
    LOOP
        -- ---------- catalog: product + ảnh + inventory ----------
        -- Danh mục theo tên (1 trong 15 danh mục chuẩn của V23_1, BR-CAT-01)
        SELECT category_id INTO v_cat FROM catalog.category
         WHERE category_name = t.p_category AND status = 'ACTIVE';
        IF v_cat IS NULL THEN
            RAISE EXCEPTION 'Thiếu danh mục chuẩn ACTIVE "%": hãy chạy Flyway (V23_1) trước.', t.p_category;
        END IF;
        INSERT INTO catalog.product (category_id, product_name, product_condition, product_branch,
                                     description, price, status, review_status, sales_channel, created_at)
        VALUES (v_cat, t.p_name, t.p_cond, t.p_brand,
                t.p_descr, t.p_price, 'ACTIVE', 'APPROVED', 'CONSIGNMENT', now() - (t.n * interval '3 hours'))
        RETURNING product_id INTO pid;

        gseq := gseq + 1;
        INSERT INTO catalog.product_image (product_id, image_url, is_primary, display_order)
        VALUES (pid, v_image_base || '/' || (((gseq - 1) % v_image_count) + 1) || '.png', TRUE, 0);

        INSERT INTO catalog.inventory (user_id, warehouse_id, product_id, sku,
                                       reserved_quantity, total_quantity, unavailable_quantity)
        VALUES (v_seller, v_whs[((t.n - 1) % cardinality(v_whs)) + 1], pid,
                'FC-' || lpad(t.n::text, 3, '0'), 0, 1, 0);

        -- ---------- auction ----------
        v_start := GREATEST(1000000, floor(t.p_price * 0.60 / 1000000) * 1000000);
        v_inc   := GREATEST(1000000, floor(t.p_price * 0.02 / 1000000) * 1000000);

        IF t.n <= 10 THEN
            -- ACTIVE: đã mở ~2 ngày, còn lại ~8.5 – 10 ngày (mỗi phiên lệch nhau 4 giờ)
            v_status := 'ACTIVE';
            v_en := now() + (v_days * interval '1 day') - ((t.n - 1) * interval '4 hours');
            v_st := v_en - (v_days + 2) * interval '1 day';
        ELSE
            -- SCHEDULED: mở sau 1, 2, ..., 10 ngày; kéo dài v_days ngày
            v_status := 'SCHEDULED';
            v_st := now() + ((t.n - 10) * interval '1 day');
            v_en := v_st + v_days * interval '1 day';
        END IF;

        INSERT INTO auction.auction (product_id, start_time, end_time, bid_increment, start_price,
                                     spot_price, status, created_at)
        VALUES (pid, v_st, v_en, v_inc, v_start, t.p_price, v_status, LEAST(v_st, now()) - interval '1 day')
        RETURNING auction_id INTO aid;

        -- ---------- bid: chỉ phiên ACTIVE; 1–4 bid tăng dần của buyer ----------
        IF v_status = 'ACTIVE' THEN
            nbids := 1 + (t.n % 4);
            FOR k IN 1..nbids LOOP
                INSERT INTO trading.bid (user_id, auction_id, bid_amount, bid_time, status)
                VALUES (v_buyer, aid, v_start + k * v_inc,
                        now() - ((nbids - k + 1) * interval '5 hours') - (t.n * interval '7 minutes'),
                        'VALID');
            END LOOP;
        END IF;
    END LOOP;

    RAISE NOTICE 'Đã tạo 10 phiên ACTIVE + 10 phiên SCHEDULED (SKU FC-001..FC-020).';
END
$seed$;

COMMIT;

-- =====================================================================
-- KIỂM TRA NHANH: top 5 lot đang live theo giá cao nhất (chính là 5 slide của carousel)
-- =====================================================================
-- SELECT a.auction_id, p.product_name, coalesce(max(b.bid_amount), a.start_price) AS current_price,
--        count(b.bid_id) AS bids, a.end_time
--   FROM auction.auction a
--   JOIN catalog.product p ON p.product_id = a.product_id
--   LEFT JOIN trading.bid b ON b.auction_id = a.auction_id AND b.status = 'VALID'
--  WHERE a.status = 'ACTIVE'
--  GROUP BY a.auction_id, p.product_name, a.start_price, a.end_time
--  ORDER BY current_price DESC, a.auction_id
--  LIMIT 5;

-- =====================================================================
-- DỌN DẸP: xoá toàn bộ dữ liệu của file này (bỏ comment rồi chạy) để seed lại từ đầu
-- =====================================================================
-- BEGIN;
-- CREATE TEMP TABLE _fc ON COMMIT DROP AS
--   SELECT i.product_id, a.auction_id
--     FROM catalog.inventory i
--     LEFT JOIN auction.auction a ON a.product_id = i.product_id
--    WHERE i.sku LIKE 'FC-%';
-- DELETE FROM trading.bid            WHERE auction_id IN (SELECT auction_id FROM _fc);
-- DELETE FROM trading.auto_bid       WHERE auction_id IN (SELECT auction_id FROM _fc);
-- DELETE FROM auction.auction_deposit WHERE auction_id IN (SELECT auction_id FROM _fc);
-- DELETE FROM auction.auction        WHERE auction_id IN (SELECT auction_id FROM _fc);
-- DELETE FROM catalog.product_image  WHERE product_id IN (SELECT product_id FROM _fc);
-- DELETE FROM catalog.inventory      WHERE sku LIKE 'FC-%';
-- DELETE FROM catalog.product        WHERE product_id IN (SELECT product_id FROM _fc);
-- COMMIT;
