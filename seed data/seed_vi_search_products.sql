-- =====================================================================
-- DỮ LIỆU TIẾNG VIỆT ĐỂ THỬ TÌM KIẾM BM25 + FUZZY
--   35 sản phẩm Mua trên sàn (DIRECT_SALE, đã duyệt, còn hàng)  → /buyer/mua-tren-san
--   15 phiên đấu giá (ACTIVE / SCHEDULED)                       → /buyer/auctions
-- Người bán: seller@gmail.com. Mỗi dòng có SKU 'VI-SEED-…' nên chạy lại nhiều lần không bị nhân đôi.
-- Tên được chọn để thử: không dấu ("dong ho"), gõ sai ("rolx", "samsnug"), gõ dở ("gund"),
-- nhiều sản phẩm cùng từ ("Đồng hồ", "Rolex" chỉ có trong mô tả của Omega), số/năm ("1972", "256GB").
-- CÁCH CHẠY:
--   psql -U postgres -d Nexus -v ON_ERROR_STOP=1 -f "seed data/seed_vi_search_products.sql"
-- GỠ: xem khối "GỠ DỮ LIỆU" ở cuối file. Chỉ dùng ở DB phát triển/QA.
-- =====================================================================

SET client_encoding = 'UTF8';

DO $$
DECLARE
    v_seller    bigint := (SELECT user_id FROM identity.users WHERE user_mail = 'seller@gmail.com');
    r           record;
    v_cat       bigint;
    v_pid       bigint;
    v_wh        bigint;
    v_added     int := 0;
    v_skipped   int := 0;
BEGIN
    IF v_seller IS NULL THEN
        RAISE EXCEPTION 'Không tìm thấy seller@gmail.com — hãy chạy seed_data_all_tables.sql trước';
    END IF;

    FOR r IN
        SELECT * FROM (VALUES
        -- code, kiểu (SALE = Mua trên sàn / LIVE = đang đấu giá / SOON = sắp diễn ra), danh mục, tên, hãng, tình trạng, mô tả, giá (VND), số lượng, ảnh
        ('S01','SALE','Đồng hồ','Đồng hồ Casio G-Shock GA-2100 đen nhám','Casio','EXCELLENT','Vỏ carbon siêu nhẹ, chống nước 200m, mặt bát giác "CasiOak". Fullbox, bảo hành chính hãng 12 tháng.',3200000,5,'/images/1.png'),
        ('S02','SALE','Đồng hồ','Đồng hồ Seiko 5 Sports SRPD55 lặn biển','Seiko','VERY_GOOD','Máy cơ tự động 4R36, trữ cót 41 giờ, mặt xanh navy, dây thép không gỉ.',6500000,3,'/images/1.png'),
        ('S03','SALE','Đồng hồ','Đồng hồ Orient Bambino cổ điển mặt kem','Orient','EXCELLENT','Phong cách dress watch, kính cong, kim xanh nhiệt, dây da bò Ý màu nâu.',4100000,4,'/images/1.png'),
        ('S04','SALE','Đồng hồ','Đồng hồ Citizen Eco-Drive năng lượng ánh sáng','Citizen','GOOD','Không cần thay pin, sạc bằng ánh sáng. Có vết xước nhẹ trên dây kim loại.',2900000,2,'/images/1.png'),
        ('S05','SALE','Túi xách hàng hiệu','Túi xách Charles & Keith da bò màu nâu','Charles & Keith','EXCELLENT','Túi tote công sở, ngăn chứa laptop 13 inch, khoá kim loại vàng.',1850000,6,'/images/2.png'),
        ('S06','SALE','Túi xách hàng hiệu','Túi đeo chéo Coach Tabby mini màu đỏ đô','Coach','VERY_GOOD','Da thật mềm, quai xích tháo rời, kèm túi chống bụi và hoá đơn mua tại Singapore.',7900000,2,'/images/2.png'),
        ('S07','SALE','Túi xách hàng hiệu','Ví da Montblanc Meisterstück 6 ngăn','Montblanc','EXCELLENT','Ví nam da bê đen, logo ngôi sao trắng, hộp và thẻ bảo hành đầy đủ.',8800000,3,'/images/2.png'),
        ('S08','SALE','Trang sức & đá quý','Nhẫn bạc 925 đính đá Zircon','PNJ','EXCELLENT','Nhẫn nữ size 12, đá Zircon cắt giác trái tim, xi bạch kim chống xỉn.',890000,10,'/images/3.png'),
        ('S09','SALE','Trang sức & đá quý','Dây chuyền vàng 18K mặt ngọc trai Akoya','PNJ','EXCELLENT','Ngọc trai Akoya Nhật Bản 8mm, dây vàng 18K dài 45cm, có giấy kiểm định.',12500000,2,'/images/3.png'),
        ('S10','SALE','Trang sức & đá quý','Bông tai vàng trắng đính kim cương tấm','DOJI','VERY_GOOD','Vàng trắng 14K, kim cương tấm tổng 0.2 carat, khoá chốt an toàn.',9600000,3,'/images/3.png'),
        ('S11','SALE','Sneakers','Giày Nike Air Jordan 1 Retro High Chicago','Nike','VERY_GOOD','Size 42, phối đỏ trắng đen huyền thoại, đế còn 90%, kèm hộp gốc.',11500000,1,'/images/4.png'),
        ('S12','SALE','Sneakers','Giày Adidas Ultraboost 22 trắng','Adidas','EXCELLENT','Size 41, đệm Boost êm, mới đi 2 lần, phù hợp chạy bộ đường dài.',2700000,4,'/images/4.png'),
        ('S13','SALE','Sneakers','Giày Biti''s Hunter Street xanh rêu','Biti''s','EXCELLENT','Hàng Việt Nam chất lượng cao, đế Phylon nhẹ, size 40–43.',790000,12,'/images/4.png'),
        ('S14','SALE','Trading Card','Thẻ Pokémon Charizard bản Base Set 1999','Pokémon','GOOD','Thẻ Rồng lửa Charizard holo bản Base Set Unlimited, viền hơi trắng, chưa chấm điểm PSA.',18000000,1,'/images/5.png'),
        ('S15','SALE','Figure & mô hình','Mô hình Gundam RX-78-2 Master Grade 1/100','Bandai','EXCELLENT','Bộ kit nhựa chưa lắp, nguyên seal, kèm decal nước và hướng dẫn tiếng Nhật.',1450000,8,'/images/6.png'),
        ('S16','SALE','Figure & mô hình','Figure One Piece Luffy Gear 5 chính hãng','Bandai','EXCELLENT','Tượng Luffy hình thái Nika cao 25cm, tem chống giả Bandai Spirits.',2350000,5,'/images/6.png'),
        ('S17','SALE','LEGO sưu tầm','LEGO Technic Lamborghini Sián 42115','LEGO','VERY_GOOD','3.696 chi tiết, đã lắp và trưng bày trong tủ kính, đủ hộp và sách hướng dẫn.',9900000,1,'/images/7.png'),
        ('S18','SALE','LEGO sưu tầm','LEGO Star Wars Millennium Falcon 75257','LEGO','EXCELLENT','Phi thuyền Millennium Falcon kèm 7 minifigure, hộp còn nguyên seal.',4300000,3,'/images/7.png'),
        ('S19','SALE','Đồ cổ','Bình gốm Bát Tràng men rạn vẽ tay','Bát Tràng','VERY_GOOD','Bình cao 40cm, men rạn cổ, hoạ tiết rồng mây vẽ tay bởi nghệ nhân làng gốm Bát Tràng.',3600000,2,'/images/8.png'),
        ('S20','SALE','Đồ cổ','Ấm tử sa Nghi Hưng khắc chữ thư pháp','Nghi Hưng','GOOD','Ấm trà đất tím dung tích 200ml, thân khắc thơ Đường, có dấu triện dưới đáy.',2200000,3,'/images/8.png'),
        ('S21','SALE','Đồ cổ','Tượng đồng Phật Di Lặc mạ vàng','Đồ đồng Ý Yên','EXCELLENT','Tượng đúc đồng vàng nguyên khối cao 30cm, hoàn thiện thủ công tại làng nghề Ý Yên, Nam Định.',5400000,2,'/images/8.png'),
        ('S22','SALE','Tranh nghệ thuật','Tranh sơn mài phong cảnh làng quê Bắc Bộ','Xưởng sơn mài Hạ Thái','EXCELLENT','Kích thước 60x90cm, cẩn vỏ trứng và dát vàng, cảnh luỹ tre, mái đình, cánh đồng lúa.',7200000,1,'/images/9.png'),
        ('S23','SALE','Tranh nghệ thuật','Tranh lụa thiếu nữ áo dài bên hoa sen','Họa sĩ Minh Châu','EXCELLENT','Tranh lụa vẽ tay khổ 50x70cm, đóng khung gỗ sồi, kèm chứng nhận của tác giả.',4800000,1,'/images/9.png'),
        ('S24','SALE','Máy ảnh & ống kính','Máy ảnh Fujifilm X100V bạc','Fujifilm','VERY_GOOD','Cảm biến APS-C 26MP, ống kính 23mm f/2, shutter count 3.200, kèm 2 pin.',28500000,1,'/images/10.png'),
        ('S25','SALE','Máy ảnh & ống kính','Ống kính Canon EF 50mm f/1.8 STM','Canon','EXCELLENT','Ống kính chân dung "50 đồng" xoá phông đẹp, lấy nét êm, không mốc không rơ.',2300000,4,'/images/10.png'),
        ('S26','SALE','Nhạc cụ','Đàn guitar Yamaha C40 cổ điển','Yamaha','VERY_GOOD','Guitar classic dây nylon cho người mới học, mặt gỗ vân sam, kèm bao đàn.',2100000,3,'/images/5.png'),
        ('S27','SALE','Nhạc cụ','Đàn bầu gỗ trắc chế tác thủ công','Làng nghề Đào Xá','EXCELLENT','Nhạc cụ dân tộc Việt Nam, thân gỗ trắc, cần đàn sừng trâu, có cần đàn điện tử.',3900000,2,'/images/5.png'),
        ('S28','SALE','Điện thoại','Điện thoại iPhone 13 Pro Max 256GB xanh Sierra','Apple','VERY_GOOD','Máy quốc tế, pin 88%, Face ID hoạt động tốt, kèm cáp sạc và ốp lưng.',15900000,2,'/images/6.png'),
        ('S29','SALE','Điện thoại','Điện thoại Samsung Galaxy Z Flip5 tím','Samsung','EXCELLENT','Màn hình gập 6.7 inch, bản 8GB/256GB, còn bảo hành chính hãng 9 tháng.',14200000,2,'/images/6.png'),
        ('S30','SALE','Laptop','Laptop MacBook Air M2 13 inch 2022','Apple','EXCELLENT','Chip Apple M2, RAM 8GB, SSD 256GB, sạc 38 lần, màu xám không gian.',19800000,2,'/images/7.png'),
        ('S31','SALE','Laptop','Laptop Dell XPS 13 9310 màn hình cảm ứng','Dell','GOOD','Core i7 thế hệ 11, RAM 16GB, màn 4K cảm ứng, có vài vết xước ở mặt lưng.',16500000,1,'/images/7.png'),
        ('S32','SALE','Nước hoa cao cấp','Nước hoa Chanel Coco Mademoiselle 100ml','Chanel','EXCELLENT','Hương cam chanh, hoa hồng và hoắc hương. Chai còn 95%, hàng xách tay Pháp.',3500000,3,'/images/3.png'),
        ('S33','SALE','Nước hoa cao cấp','Nước hoa Dior Sauvage EDT 60ml','Dior','EXCELLENT','Mùi hương nam tính, tươi mát với tiêu Calabria và ambroxan. Nguyên seal.',2650000,5,'/images/3.png'),
        ('S34','SALE','Xe sưu tầm','Mô hình xe Vespa Primavera tỉ lệ 1/18','Maisto','EXCELLENT','Mô hình kim loại đúc, bánh xe xoay được, màu xanh bạc hà, kèm đế trưng bày.',650000,9,'/images/4.png'),
        ('S35','SALE','Xe sưu tầm','Mô hình xe Honda Super Cub 50 cổ tỉ lệ 1/12','Honda','VERY_GOOD','Chiếc "Cub 50" huyền thoại của Việt Nam thập niên 60, chi tiết sắc nét.',890000,6,'/images/4.png'),

        ('A01','LIVE','Đồng hồ','Đồng hồ Rolex Submariner Date 126610LN','Rolex','EXCELLENT','Mặt đen, viền Cerachrom, máy 3235. Fullbox, thẻ bảo hành 2022.',265000000,1,'/images/1.png'),
        ('A02','LIVE','Đồng hồ','Đồng hồ Omega Seamaster Diver 300M','Omega','VERY_GOOD','Mặt sóng biển xanh, máy Co-Axial 8800. Đối thủ trực tiếp của Rolex Submariner trong dòng đồng hồ lặn.',98000000,1,'/images/1.png'),
        ('A03','SOON','Đồng hồ','Đồng hồ Patek Philippe Calatrava 5196 vàng hồng','Patek Philippe','EXCELLENT','Vỏ vàng hồng 18K, máy lên cót tay, kim giây nhỏ ở vị trí 6 giờ.',720000000,1,'/images/1.png'),
        ('A04','LIVE','Túi xách hàng hiệu','Túi Hermès Birkin 30 da Togo màu cam','Hermès','EXCELLENT','Khoá vàng, tem năm sản xuất 2021, kèm hoá đơn, hộp và túi chống bụi.',850000000,1,'/images/2.png'),
        ('A05','SOON','Túi xách hàng hiệu','Túi Louis Vuitton Neverfull MM hoạ tiết Monogram','Louis Vuitton','VERY_GOOD','Da canvas Monogram cổ điển, quai da đã lên màu mật ong, kèm ví nhỏ.',32000000,1,'/images/2.png'),
        ('A06','LIVE','Trang sức & đá quý','Nhẫn kim cương 2 carat nước D kiểm định GIA','Tiffany & Co.','EXCELLENT','Kim cương giác tròn 2.01 carat, độ tinh khiết VVS1, nước D, ổ bạch kim.',1250000000,1,'/images/3.png'),
        ('A07','LIVE','Đồ cổ','Bình gốm Chu Đậu men lam thế kỷ 15','Gốm Chu Đậu','GOOD','Bình gốm hoa lam vẽ chim công, có giấy giám định niên đại, miệng sứt nhẹ.',180000000,1,'/images/8.png'),
        ('A08','SOON','Đồ cổ','Bộ sưu tập tiền giấy cổ Việt Nam thời Bảo Đại (20 tờ)','Sưu tầm tư nhân','GOOD','20 tờ tiền giấy Đông Dương và Việt Nam giai đoạn 1945–1954, bảo quản trong album.',15000000,1,'/images/8.png'),
        ('A09','LIVE','Tranh nghệ thuật','Tranh sơn dầu phố cổ Hà Nội mùa thu','Họa sĩ Nguyễn Thành','EXCELLENT','Sơn dầu trên toan 80x100cm, phong cách tranh phố cổ, mái ngói rêu phong và hàng cây lá vàng.',45000000,1,'/images/9.png'),
        ('A10','LIVE','Sneakers','Giày Nike Dunk Low Travis Scott phiên bản giới hạn','Nike','EXCELLENT','Size 42.5, deadstock chưa đi, kèm hộp và dây giày phụ.',38000000,1,'/images/4.png'),
        ('A11','SOON','Trading Card','Thẻ Yu-Gi-Oh! Rồng Trắng Mắt Xanh bản 1st Edition','Konami','VERY_GOOD','Blue-Eyes White Dragon bản LOB 1st Edition, đã chấm điểm PSA 8.',62000000,1,'/images/5.png'),
        ('A12','LIVE','Máy ảnh & ống kính','Máy ảnh Leica M6 phim cổ điển 1985','Leica','VERY_GOOD','Máy ảnh phim rangefinder, đo sáng hoạt động tốt, kèm ống kính Summicron 35mm f/2.',135000000,1,'/images/10.png'),
        ('A13','SOON','Nhạc cụ','Đàn piano Yamaha U3 cũ Nhật Bản','Yamaha','GOOD','Piano cơ upright sản xuất 1988 tại Nhật, đã lên dây và vệ sinh bộ máy.',42000000,1,'/images/5.png'),
        ('A14','LIVE','Xe sưu tầm','Xe Vespa Sprint 1972 nguyên bản','Piaggio','GOOD','Xe máy cổ còn giấy tờ gốc, máy nổ êm, sơn zin màu xanh dương nhạt.',85000000,1,'/images/4.png'),
        ('A15','SOON','LEGO sưu tầm','LEGO Icons Tháp Eiffel 10307','LEGO','EXCELLENT','Mô hình cao 1,49m với 10.001 chi tiết, hộp nguyên seal chưa mở.',18500000,1,'/images/7.png')
        ) AS t(code, kind, cat_name, name, brand, cond, descr, price, qty, img)
    LOOP
        IF EXISTS (SELECT 1 FROM catalog.inventory WHERE sku = 'VI-SEED-' || r.code) THEN
            v_skipped := v_skipped + 1;
            CONTINUE;
        END IF;
        SELECT category_id INTO v_cat FROM catalog.category WHERE category_name = r.cat_name;
        IF v_cat IS NULL THEN
            RAISE EXCEPTION 'Không có danh mục "%"', r.cat_name;
        END IF;
        -- Rải đều 5 kho
        v_wh := (SELECT warehouse_id FROM catalog.warehouse ORDER BY warehouse_id
                 OFFSET (substr(r.code, 2)::int % (SELECT count(*) FROM catalog.warehouse)) LIMIT 1);

        INSERT INTO catalog.product (category_id, product_name, product_branch, product_condition, description, price,
                                     status, review_status, sales_channel, reviewed_at, submitted_at,
                                     shipping_weight_grams, shipping_length_cm, shipping_width_cm, shipping_height_cm,
                                     created_at)
        VALUES (v_cat, r.name, r.brand, r.cond, r.descr, r.price,
                'ACTIVE', 'APPROVED', CASE WHEN r.kind = 'SALE' THEN 'DIRECT_SALE' ELSE 'CONSIGNMENT' END, now(), now(),
                1000, 30, 20, 15,
                now() - (substr(r.code, 2)::int * interval '2 hours'))
        RETURNING product_id INTO v_pid;

        INSERT INTO catalog.product_image (product_id, image_url, is_primary, display_order)
        VALUES (v_pid, r.img, TRUE, 0);

        INSERT INTO catalog.inventory (user_id, warehouse_id, product_id, sku, total_quantity, insured_value)
        VALUES (v_seller, v_wh, v_pid, 'VI-SEED-' || r.code, r.qty, r.price);

        IF r.kind <> 'SALE' THEN
            INSERT INTO auction.auction (product_id, start_time, end_time, start_price, bid_increment, bid_increment_percent,
                                         reserve_price, status, extended_bidding, submitted_at, service_type)
            VALUES (v_pid,
                    CASE WHEN r.kind = 'LIVE' THEN now() - interval '1 hour'
                         ELSE now() + (substr(r.code, 2)::int % 3 + 1) * interval '1 day' END,
                    CASE WHEN r.kind = 'LIVE' AND r.code = 'A02' THEN now() + interval '40 minutes' -- tab "Sắp kết thúc"
                         WHEN r.kind = 'LIVE' THEN now() + (substr(r.code, 2)::int % 5 + 2) * interval '1 day'
                         ELSE now() + interval '7 days' END,
                    r.price, round(r.price * 0.05), 5,
                    r.price, CASE WHEN r.kind = 'LIVE' THEN 'ACTIVE' ELSE 'SCHEDULED' END, TRUE, now(), 'ONLINE');
        END IF;
        v_added := v_added + 1;
    END LOOP;

    RAISE NOTICE 'Seed tiếng Việt: thêm % dòng, bỏ qua % dòng đã có', v_added, v_skipped;
END $$;

-- =====================================================================
-- GỠ DỮ LIỆU (chạy tay khi cần; sẽ lỗi khoá ngoại nếu các lô đã có bid / cọc / đơn hàng):
--   BEGIN;
--   CREATE TEMP TABLE vi_seed AS SELECT product_id FROM catalog.inventory WHERE sku LIKE 'VI-SEED-%';
--   DELETE FROM auction.auction       WHERE product_id IN (SELECT product_id FROM vi_seed);
--   DELETE FROM catalog.inventory     WHERE product_id IN (SELECT product_id FROM vi_seed);
--   DELETE FROM catalog.product_image WHERE product_id IN (SELECT product_id FROM vi_seed);
--   DELETE FROM catalog.product       WHERE product_id IN (SELECT product_id FROM vi_seed);
--   COMMIT;
-- =====================================================================
