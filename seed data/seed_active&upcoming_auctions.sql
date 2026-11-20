-- =====================================================================
-- SEED BỔ SUNG: 10 phiên ACTIVE + 10 phiên SCHEDULED (upcoming) — thời gian dài ~10 ngày
-- Mục đích: test carousel "Featured" (top 5 giá bid cao nhất) ở trang Buyer Home
--           và mục "Curated Auction Sessions".
-- =====================================================================
-- CÁCH CHẠY: sau Flyway hiện tại và seed_data_all_tables.sql (buyer/seller, category, warehouse).
--   psql -U postgres -d Nexus -v ON_ERROR_STOP=1 -f "seed data/seed_active&upcoming_auctions.sql"
--   (hoặc mở file này bằng DBeaver / pgAdmin rồi chạy cả file)
--
-- QUY ƯỚC
--   * Tạo 20 product mới (ACTIVE) + 1 ảnh chính + 1 dòng inventory (SKU 'FC-001'..'FC-020') thuộc seller@gmail.com.
--   * Phiên 1..10  = ACTIVE   : bắt đầu cách đây ~2 ngày, kết thúc sau ~8.5 – 10 ngày. Có 1–4 bid VALID của buyer@gmail.com
--                               nên current_price = bid cao nhất (khác giá khởi điểm).
--   * Phiên 11..20 = SCHEDULED: bắt đầu sau 1, 2, ... 10 ngày, mỗi phiên kéo dài 10 ngày. Chưa có bid.
--   * Giá nhỏ để dễ test (niêm yết 310.000 – 5.200.000 đ). Bước giá theo BidIncrements (5% khởi điểm),
--     bid đi đúng từng bước; cọc LOCKED đúng DepositAmounts (10% khởi điểm, tối thiểu 10.000).
--     Thiếu số dư thì nạp đúng phần thiếu bằng TOP_UP, rồi chuyển balance -> held_balance + DEPOSIT_LOCK.
--   * Chạy lại: giữ lot/bid hiện có, sửa cọc FC ACTIVE bị thiếu/PENDING; không cộng tiền hay khoá cọc hai lần.
--     Không mở lại phiên đã đóng hoặc cọc đã xử lý (HELD/REFUNDED/FORFEITED).
--   * Chỉ dùng ở DB phát triển/QA; muốn đặt lại dùng DB mới, không xoá audit hay dữ liệu thanh toán.
--
-- ẢNH: giống seed gốc, URL = v_image_base || '/' || <1..10> || '.png'. Sửa v_image_base nếu thư mục ảnh khác.
-- =====================================================================

BEGIN;
SELECT pg_advisory_xact_lock(540);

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
    v_wallet bigint; v_balance numeric; v_required numeric; v_delta numeric; v_credit numeric;
    v_deposit bigint; v_old_amount numeric; v_deposit_status text;
    funding record;
BEGIN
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
            ( 1, 'Patek Philippe Ref. 5270P Perpetual Calendar Chronograph', 'Patek Philippe',   'EXCELLENT', 'Bạch kim, lịch vạn niên chronograph, fullset hộp và giấy tờ gốc.',                     5200000, 'Đồng hồ'),
            ( 2, 'Pablo Picasso ''Tête de Femme'' Gouache (1938)',            'Pablo Picasso',    'VERY_GOOD', 'Tranh bột màu trên giấy, có chứng nhận từ quỹ tác giả và lịch sử sở hữu.',            4800000, 'Tranh nghệ thuật'),
            ( 3, 'Richard Mille RM 011 Felipe Massa Flyback Chronograph',      'Richard Mille',    'EXCELLENT', 'Vỏ titanium và carbon, flyback chronograph, số sê-ri giới hạn.',                      3900000, 'Đồng hồ'),
            ( 4, 'Rolex Daytona ''Paul Newman'' Ref. 6239 (1968)',             'Rolex',            'VERY_GOOD', 'Mặt số exotic nguyên bản, bộ máy thủ công, có thư giám định.',                         3500000, 'Đồng hồ'),
            ( 5, 'Graff Vivid Yellow Diamond Necklace, 12.50 ct',              'Graff',            'EXCELLENT', 'Dây chuyền kim cương vàng Fancy Vivid, chứng nhận GIA.',                                3100000, 'Trang sức & đá quý'),
            ( 6, 'Andy Warhol ''Campbell''s Soup I'' Screenprint (1968)',      'Andy Warhol',      'GOOD',      'Tranh lụa in từ bộ 10 tác phẩm, có dấu của nhà xuất bản.',                              2600000, 'Tranh nghệ thuật'),
            ( 7, '1955 Mercedes-Benz 300 SL Gullwing Factory Archive',         'Mercedes-Benz',    'VERY_GOOD', 'Hồ sơ xuất xưởng, ảnh và phiếu sản xuất gốc của xe 300 SL Gullwing.',                   2200000, 'Xe sưu tầm'),
            ( 8, 'Franz Kafka Handwritten Letter to Milena (1920)',            'Franz Kafka',      'GOOD',      'Thư tay hai trang, kèm xác thực của nhà lưu trữ bản thảo.',                            1700000, 'Đồ cổ'),
            ( 9, 'Cartier Panthère Onyx & Emerald Clip Brooch',                'Cartier',          'EXCELLENT', 'Trâm cài báo đen onyx, mắt ngọc lục bảo, vàng trắng 18K.',                             1200000, 'Trang sức & đá quý'),
            (10, 'Omega Speedmaster ''Moonwatch'' Ref. 105.012 (1967)',        'Omega',            'GOOD',      'Speedmaster đời đầu, bộ máy cal. 321, mặt số còn patina đẹp.',                           640000, 'Đồng hồ'),
            -- ===== 10 phiên SCHEDULED / upcoming (n = 11..20) =====
            (11, 'Vacheron Constantin Tour de l''Île (2005)',                  'Vacheron Constantin','EXCELLENT','Phiên bản kỷ niệm 250 năm, 16 chức năng phức tạp, chỉ 7 chiếc.',                     4500000, 'Đồng hồ'),
            (12, 'Claude Monet ''Waterlilies'' Oil Study (1915)',              'Claude Monet',     'VERY_GOOD', 'Tranh sơn dầu phác thảo bố cục hoa súng, nguồn gốc rõ ràng.',                         3800000, 'Tranh nghệ thuật'),
            (13, 'Patek Philippe Ref. 1518 Steel Perpetual Chronograph',       'Patek Philippe',   'GOOD',      'Bản thép cực hiếm, lịch vạn niên chronograph đầu tiên trên thế giới.',                  3300000, 'Đồng hồ'),
            (14, 'Van Cleef & Arpels Zip Necklace in Diamonds',                'Van Cleef & Arpels','EXCELLENT','Dây chuyền khoá kéo biến hình thành vòng tay, đính kim cương.',                      1450000, 'Trang sức & đá quý'),
            (15, '1964 Aston Martin DB5 Works Technical Drawings Archive',     'Aston Martin',     'VERY_GOOD', 'Bộ bản vẽ kỹ thuật gốc của xưởng Newport Pagnell.',                                     520000, 'Xe sưu tầm'),
            (16, 'Galileo Galilei Letter on Sunspots, 1612 (Period Copy)',     'Galileo Galilei',  'GOOD',      'Bản sao cùng thời kỳ của thư về vết đen Mặt Trời, bảo quản chuyên nghiệp.',            2900000, 'Đồ cổ'),
            (17, 'Jaeger-LeCoultre Reverso Grande Complication à Triptyque',   'Jaeger-LeCoultre', 'EXCELLENT', 'Ba mặt số, lịch vạn niên và tourbillon, vàng hồng 18K.',                                980000, 'Đồng hồ'),
            (18, 'Jean-Michel Basquiat ''Untitled'' Oil Stick Drawing (1982)', 'Jean-Michel Basquiat','VERY_GOOD','Bản vẽ sáp dầu trên giấy, có chứng nhận Authentication Committee.',                  3400000, 'Tranh nghệ thuật'),
            (19, 'Tiffany & Co. Fancy Intense Blue Diamond Ring, 4.06 ct',     'Tiffany & Co.',    'EXCELLENT', 'Nhẫn kim cương xanh Fancy Intense, chế tác bạch kim, kèm hộp xanh Tiffany.',            2700000, 'Trang sức & đá quý'),
            (20, 'Lamborghini Miura SV Original Press Kit & Build Sheet (1971)','Lamborghini',     'GOOD',      'Bộ hồ sơ báo chí và phiếu sản xuất nguyên bản của Miura SV.',                            310000, 'Xe sưu tầm')
        ) AS v(n, p_name, p_brand, p_cond, p_descr, p_price, p_category)
        ORDER BY n
    LOOP
        IF EXISTS (SELECT 1 FROM catalog.inventory WHERE sku = 'FC-' || lpad(t.n::text, 3, '0')) THEN
            CONTINUE;
        END IF;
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
        -- Giá nhỏ để dễ test: khởi điểm 60% giá niêm yết, làm tròn xuống bội 1.000
        v_start := GREATEST(100000, floor(t.p_price * 0.60 / 1000) * 1000);
        -- Khớp BidIncrements.fromStartingPrice: 5%, dưới 10.000 làm tròn lên bội 1.000, còn lại bội 10.000
        v_inc   := CASE WHEN v_start * 0.05 < 10000 THEN ceil(v_start * 0.05 / 1000) * 1000
                        ELSE ceil(v_start * 0.05 / 10000) * 10000 END;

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
                                     bid_increment_percent, reserve_price, spot_price, status, created_at)
        VALUES (pid, v_st, v_en, v_inc, v_start, 5, v_start, t.p_price, v_status, LEAST(v_st, now()) - interval '1 day')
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

    -- Repair original FC fixtures too; each (bidder, lot) locks one deposit, not one per bid.
    FOR funding IN
        SELECT b.user_id, b.auction_id, a.start_price, min(b.bid_time) AS first_bid
        FROM trading.bid b JOIN auction.auction a USING (auction_id)
        WHERE b.status='VALID' AND a.status='ACTIVE'
          AND EXISTS (SELECT 1 FROM catalog.inventory i WHERE i.product_id=a.product_id
                      AND i.sku ~ '^FC-[0-9]{3}$')
        GROUP BY b.user_id, b.auction_id, a.start_price
        ORDER BY b.user_id, b.auction_id
    LOOP
        INSERT INTO commerce.wallet(user_id) VALUES (funding.user_id) ON CONFLICT(user_id) DO NOTHING;
        SELECT wallet_id, balance INTO v_wallet, v_balance FROM commerce.wallet
        WHERE user_id=funding.user_id FOR UPDATE;
        SELECT deposit_id, required_amount, status INTO v_deposit, v_old_amount, v_deposit_status
        FROM auction.auction_deposit WHERE auction_id=funding.auction_id AND user_id=funding.user_id FOR UPDATE;
        IF v_deposit_status IS NOT NULL AND v_deposit_status NOT IN ('LOCKED','PENDING') THEN
            CONTINUE; -- Do not undo a real settlement/refund/forfeiture on rerun.
        END IF;
        -- Khớp DepositAmounts.of: 10%, làm tròn lên bội 10.000, tối thiểu 10.000, không quá giá khởi điểm
        v_required := LEAST(GREATEST(ceil(funding.start_price * 0.10 / 10000) * 10000, 10000), funding.start_price);
        v_delta := v_required - CASE WHEN v_deposit_status='LOCKED' THEN v_old_amount ELSE 0 END;
        v_credit := greatest(0, v_delta-v_balance);
        IF v_credit > 0 THEN
            UPDATE commerce.wallet SET balance=balance+v_credit WHERE wallet_id=v_wallet;
            INSERT INTO commerce.wallet_transaction(wallet_id,transaction_type,amount,status)
            VALUES(v_wallet,'TOP_UP',v_credit,'SUCCESS');
        END IF;
        IF v_delta <> 0 THEN
            UPDATE commerce.wallet SET balance=balance-v_delta, held_balance=held_balance+v_delta WHERE wallet_id=v_wallet;
            INSERT INTO commerce.wallet_transaction(wallet_id,transaction_type,amount,status)
            VALUES(v_wallet,CASE WHEN v_delta>0 THEN 'DEPOSIT_LOCK' ELSE 'DEPOSIT_REFUND' END,abs(v_delta),'SUCCESS');
        END IF;
        INSERT INTO auction.auction_deposit(auction_id,user_id,required_amount,status,paid_at)
        VALUES(funding.auction_id,funding.user_id,v_required,'LOCKED',funding.first_bid-interval '1 second')
        ON CONFLICT(auction_id,user_id) DO UPDATE
        SET required_amount=excluded.required_amount, status='LOCKED',
            paid_at=coalesce(auction.auction_deposit.paid_at,excluded.paid_at), refunded_at=NULL;
    END LOOP;
    RAISE NOTICE 'FC QA seed ready: lots preserved, ACTIVE bids have funded deposits.';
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

-- Muốn đặt lại toàn bộ dữ liệu: tạo DB phát triển mới rồi chạy Flyway và seed.
-- Không xoá cọc/giao dịch/ví/audit riêng lẻ vì sẽ làm lệch sổ tiền.
