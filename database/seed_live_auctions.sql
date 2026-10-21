-- =====================================================================
-- Dữ liệu test cho trang Live Auctions (GET /api/v1/auction/auction_list)
-- Chạy lại nhiều lần được: mỗi lần chạy sẽ xoá dữ liệu seed cũ rồi tạo lại,
-- thời gian tính theo now() nên tab Ending Soon / Upcoming luôn đúng.
-- Dữ liệu seed được đánh dấu bằng description bắt đầu '[seed-live-auctions]'.
-- Cần sẵn ít nhất 1 user trong identity.users (dùng làm người bid / đăng ký cọc).
-- Ảnh lấy từ Wikimedia Commons (ảnh đầu tiên của mỗi lot là ảnh chính).
--
--   psql -h localhost -U postgres -d Nexus -f database/seed_live_auctions.sql
--
-- Kết quả mong đợi (không chọn tab = 15 lot, lot CANCELLED bị ẩn):
--   LIVE_NOW 8 · ENDING_SOON 2 · UPCOMING 4 · MOST_POPULAR 2 · ENDED 3
-- =====================================================================
SET client_encoding = 'UTF8'; -- psql trên Windows mặc định đọc file theo WIN1252 làm hỏng chữ "Hermès"
BEGIN;

-- ---------- Xoá dữ liệu seed cũ ----------
DELETE FROM trading.bid WHERE auction_id IN (
    SELECT a.auction_id FROM auction.auction a
    JOIN catalog.product p ON p.product_id = a.product_id
    WHERE p.description LIKE '[seed-live-auctions]%');
DELETE FROM auction.auction_deposit WHERE auction_id IN (
    SELECT a.auction_id FROM auction.auction a
    JOIN catalog.product p ON p.product_id = a.product_id
    WHERE p.description LIKE '[seed-live-auctions]%');
DELETE FROM auction.auction WHERE product_id IN (
    SELECT product_id FROM catalog.product WHERE description LIKE '[seed-live-auctions]%');
DELETE FROM catalog.product_image WHERE product_id IN (
    SELECT product_id FROM catalog.product WHERE description LIKE '[seed-live-auctions]%');
DELETE FROM catalog.product WHERE description LIKE '[seed-live-auctions]%';
DELETE FROM catalog.category WHERE description LIKE '[seed-live-auctions]%';

DO $$
DECLARE
    u1 BIGINT := (SELECT min(user_id) FROM identity.users);
    u2 BIGINT := (SELECT max(user_id) FROM identity.users);
    wm CONSTANT TEXT := 'https://thumb.wikimedia.org/wikipedia/commons/thumb/';
    up CONSTANT TEXT := 'https://upload.wikimedia.org/wikipedia/commons/';
    cat RECORD;
    lot RECORD;
    v_product BIGINT;
    v_auction BIGINT;
    v_start TIMESTAMPTZ;
    v_end TIMESTAMPTZ;
    i INT;
BEGIN
    IF u1 IS NULL THEN
        RAISE EXCEPTION 'Cần ít nhất 1 user trong identity.users trước khi seed';
    END IF;

    -- ---------- Danh mục ----------
    FOR cat IN SELECT * FROM (VALUES
        ('Haute Horlogerie'), ('Post-War & Contemporary Art'), ('High Jewelry'),
        ('Rare Automobilia'), ('Rare Luxury Goods'), ('Imperial Ceramics')) AS t(name)
    LOOP
        INSERT INTO catalog.category (category_name, description)
        VALUES (cat.name, '[seed-live-auctions] ' || cat.name);
    END LOOP;

    -- ---------- Lot ----------
    -- kind: ACTIVE (offset = còn lại bao lâu), SCHEDULED (offset = bao lâu nữa bắt đầu),
    --       ENDED (offset = đã kết thúc bao lâu), CANCELLED
    FOR lot IN SELECT * FROM (VALUES
        -- name, category, condition, brand, kind, start_price, increment, bids, offset, images
        ('1971 Rolex Cosmograph Daytona Ref. 6263 ''Big Red''',        'Haute Horlogerie',            'Excellent', 'Rolex',           'ACTIVE',    190000,  5000, 24, interval '2 hours 14 minutes', ARRAY[
            wm || '7/74/Rolex_Daytona_ref._6263%2C_primi_anni_Settanta.jpg/960px-Rolex_Daytona_ref._6263%2C_primi_anni_Settanta.jpg',
            up || '0/08/Rolex_Daytona_Cosmograph.jpg']),
        ('Patek Philippe Ref. 2499 Perpetual Calendar Chronograph',     'Haute Horlogerie',            'Very Good', 'Patek Philippe',  'ACTIVE',   1200000, 20000, 41, interval '5 hours 41 minutes', ARRAY[
            wm || '8/82/Patek_Philippe_cronografo_calendario_perpetuo_ref._2499%2C_di_met%C3%A0_anni_Cinquanta.jpg/960px-Patek_Philippe_cronografo_calendario_perpetuo_ref._2499%2C_di_met%C3%A0_anni_Cinquanta.jpg',
            wm || 'b/b1/Patek_Philippe_crono_calendario_perpetuo_ref._2499_terza_serie_con_pulsanti_tondi_e_senza_scala_tachimetrica%2C_anni_Settanta.jpg/960px-Patek_Philippe_crono_calendario_perpetuo_ref._2499_terza_serie_con_pulsanti_tondi_e_senza_scala_tachimetrica%2C_anni_Settanta.jpg']),
        ('Jean-Michel Basquiat ''Untitled Crown'' (1982)',              'Post-War & Contemporary Art', 'Excellent', 'Basquiat',        'ACTIVE',   2500000, 50000, 34, interval '24 minutes', ARRAY[
            wm || 'b/be/Basquiat-_Untitled_.webp/960px-Basquiat-_Untitled_.webp',
            wm || '4/4b/Graffiti_Jean-Michel_Basquiat_Eme_Freethinker_Pen_Chill_Mauerpark_Berlin-Prenzlauer_Berg.jpg/960px-Graffiti_Jean-Michel_Basquiat_Eme_Freethinker_Pen_Chill_Mauerpark_Berlin-Prenzlauer_Berg.jpg']),
        ('Cartier Art Deco Colombian Emerald Brooch c.1928',            'High Jewelry',                'Good',      'Cartier',         'ACTIVE',    320000, 10000, 19, interval '3 hours 52 minutes', ARRAY[
            wm || 'b/b6/Brooch_with_pendant_-_Cartier_%2839731099992%29.jpg/960px-Brooch_with_pendant_-_Cartier_%2839731099992%29.jpg',
            wm || '4/42/Airplane_brooches_-_Cartier_%2827984414649%29.jpg/960px-Airplane_brooches_-_Cartier_%2827984414649%29.jpg']),
        ('1962 Ferrari 250 GTO Scaglietti Berlinetta Series I',         'Rare Automobilia',            'Very Good', 'Ferrari',         'ACTIVE',  12000000, 200000, 12, interval '8 hours 19 minutes', ARRAY[
            wm || '1/1a/1962_Ferrari_250_GTO_34_2.jpg/960px-1962_Ferrari_250_GTO_34_2.jpg']),
        ('Hermès Birkin 25 Himalayan Niloticus Crocodile',              'Rare Luxury Goods',           'Excellent', 'Hermès',          'ACTIVE',    180000,  5000,  9, interval '45 minutes', ARRAY[
            wm || '2/2e/Croc_Birkin_bag.jpg/960px-Croc_Birkin_bag.jpg',
            wm || '6/6b/Hermes_Ostrich_Birkin_Bag.jpg/960px-Hermes_Ostrich_Birkin_Bag.jpg']),
        ('Audemars Piguet Royal Oak Openworked Perpetual Calendar',     'Haute Horlogerie',            'Good',      'Audemars Piguet', 'ACTIVE',    280000, 10000,  0, interval '1 day 4 hours', ARRAY[
            up || '0/0f/Audemars_Piguet_Royal_Oak_in_oro_con_calendario_perpetuo%2C_met%C3%A0_anni_Novanta.jpg',
            wm || '0/05/Audemars_Piguet_Royal_Oak_ref._15202.jpg/960px-Audemars_Piguet_Royal_Oak_ref._15202.jpg']),
        ('Van Cleef & Arpels Mystery-Set Ruby Clip',                    'High Jewelry',                'very-good', 'Van Cleef',       'ACTIVE',    410000, 10000,  6, interval '2 days', ARRAY[
            wm || 'd/d2/Van_Cleef_%26_Arpels_Serti_Mysterieux_Brooch_clip.jpg/960px-Van_Cleef_%26_Arpels_Serti_Mysterieux_Brooch_clip.jpg']),
        ('Burmese Pigeon Blood Ruby Ring 8.50ct Platinum',              'High Jewelry',                'Excellent', 'Graff',           'SCHEDULED', 750000, 25000,  0, interval '1 day 8 hours', ARRAY[
            up || '4/4b/Ruby_and_Diamond_Engagement_Ring_made_by_1791_Diamond.jpg']),
        ('Imperial Qianlong Cobalt Blue & Gold Gilt Lotus Vase',        'Imperial Ceramics',           'Good',      NULL,              'SCHEDULED',1450000, 50000,  0, interval '2 days 11 hours', ARRAY[
            wm || 'e/ed/20241025_Blue_Porcelain_Vase%2C_Qianlong_Reign_of_Qing_Dynasty.jpg/960px-20241025_Blue_Porcelain_Vase%2C_Qianlong_Reign_of_Qing_Dynasty.jpg',
            wm || '9/9f/Qing_Jingdezhen_Porcelain%2C_Qianlong_Reign_31.jpg/960px-Qing_Jingdezhen_Porcelain%2C_Qianlong_Reign_31.jpg']),
        ('Andy Warhol ''Marilyn'' Screenprint 1967',                    'Post-War & Contemporary Art', 'Very Good', 'Warhol',          'SCHEDULED',3200000, 100000, 0, interval '5 hours', ARRAY[
            wm || '0/01/02026_0892_The_print_room_%E2%80%93_Marilyn_Monroe_serigraphs_and_Interview_magazine_wall_at_Andy_Warhol_Krakow_exhibition.jpg/960px-02026_0892_The_print_room_%E2%80%93_Marilyn_Monroe_serigraphs_and_Interview_magazine_wall_at_Andy_Warhol_Krakow_exhibition.jpg',
            wm || '3/34/1989_Ter-Oganian_Andy_Warhol._Marilyn_180x260.jpg/960px-1989_Ter-Oganian_Andy_Warhol._Marilyn_180x260.jpg']),
        ('Porsche 911 Carrera RS 2.7 Lightweight 1973',                 'Rare Automobilia',            'Excellent', 'Porsche',         'SCHEDULED',1100000, 25000,  0, interval '3 days 14 hours', ARRAY[
            wm || '3/3c/Porsche_911_Carrera_RS_2.7_%281972%29_Solitude_Revival_2022_1X7A0355.jpg/960px-Porsche_911_Carrera_RS_2.7_%281972%29_Solitude_Revival_2022_1X7A0355.jpg',
            wm || '8/87/Porsche_911_Carrera_RS%2C_Bj._1972-73_%282016-07-02_01_Sp%29.JPG/960px-Porsche_911_Carrera_RS%2C_Bj._1972-73_%282016-07-02_01_Sp%29.JPG']),
        ('1955 Mercedes-Benz 300 SL Gullwing Coupe',                    'Rare Automobilia',            'Very Good', 'Mercedes-Benz',   'ENDED',    1100000, 25000, 18, interval '2 hours', ARRAY[
            wm || '8/85/Mercedes-Benz_W198_300_SL_Gullwing_Genf_2019_1Y7A5009.jpg/960px-Mercedes-Benz_W198_300_SL_Gullwing_Genf_2019_1Y7A5009.jpg',
            wm || '2/24/Mercedes-Benz_W198_300_SL_Gullwing_Genf_2019_1Y7A4987.jpg/960px-Mercedes-Benz_W198_300_SL_Gullwing_Genf_2019_1Y7A4987.jpg']),
        ('Harry Winston 12.04ct Fancy Vivid Pink Diamond',              'High Jewelry',                'Excellent', 'Harry Winston',   'ENDED',    6000000, 100000, 15, interval '1 day', ARRAY[
            up || '6/63/Pink_diamond_engagement_ring_by_1791_Diamond.jpg',
            wm || '9/9b/Diamond_Rainbow_Ring_%285097283115%29.jpg/960px-Diamond_Rainbow_Ring_%285097283115%29.jpg']),
        ('Chanel Diamond Forever Classic Flap Bag',                     'Rare Luxury Goods',           'Good',      'Chanel',          'ENDED',     90000,  5000,  0, interval '3 days', ARRAY[
            up || '1/19/Chanel_CLASSIC_Double_Flap_2.55_.jpg']),
        ('Ming Dynasty Blue & White Dragon Jar (withdrawn)',            'Imperial Ceramics',           'Good',      NULL,              'CANCELLED', 800000, 20000,  3, interval '1 day', ARRAY[
            wm || '6/62/Bottle_jar_with_dragon_and_arabesque_design%2C_China%2C_Jingdezhen_kiln%2C_Ming_dynasty%2C_Yongle_period%2C_1403-1424_AD%2C_blue_and_white_-_Matsuoka_Museum_of_Art_-_Tokyo%2C_Japan_-_DSC07353.JPG/960px-thumbnail.jpg',
            wm || '4/47/China_ming_blue_dragons.JPG/960px-China_ming_blue_dragons.JPG'])
    ) AS t(name, category, cond, brand, kind, start_price, inc, bids, off, imgs)
    LOOP
        INSERT INTO catalog.product (category_id, product_name, product_condition, product_branch, description, price)
        SELECT c.category_id, lot.name, lot.cond, lot.brand, '[seed-live-auctions] ' || lot.name, lot.start_price
        FROM catalog.category c
        WHERE c.category_name = lot.category AND c.description LIKE '[seed-live-auctions]%'
        RETURNING product_id INTO v_product;

        -- Ảnh đầu tiên trong mảng là ảnh chính
        INSERT INTO catalog.product_image (product_id, image_url, is_primary, display_order)
        SELECT v_product, img.url, img.ord = 1, img.ord - 1
        FROM unnest(lot.imgs) WITH ORDINALITY AS img(url, ord);

        IF lot.kind = 'SCHEDULED' THEN
            v_start := now() + lot.off;
            v_end := v_start + interval '3 days';
        ELSIF lot.kind = 'ACTIVE' THEN
            v_end := now() + lot.off;
            v_start := v_end - interval '3 days';
        ELSE -- ENDED / CANCELLED
            v_end := now() - lot.off;
            v_start := v_end - interval '3 days';
        END IF;

        INSERT INTO auction.auction (product_id, start_time, end_time, bid_increment, start_price, status, created_at)
        VALUES (v_product, v_start, v_end, lot.inc, lot.start_price, lot.kind, v_start - interval '2 days')
        RETURNING auction_id INTO v_auction;

        -- Bid xen kẽ giữa 2 user, mỗi bid tăng 1 bước giá, rải đều trong thời gian phiên đã chạy
        FOR i IN 1..lot.bids LOOP
            INSERT INTO trading.bid (user_id, auction_id, bid_amount, bid_time, status)
            VALUES (CASE WHEN i % 2 = 0 THEN u2 ELSE u1 END,
                    v_auction,
                    lot.start_price + lot.inc * i,
                    v_start + (LEAST(v_end, now()) - v_start) * i / (lot.bids + 1),
                    'VALID');
        END LOOP;

        -- Cọc: lot sắp mở có người đăng ký trước (pre_registrations), lot có bid thì người bid đã khoá cọc
        IF lot.kind = 'SCHEDULED' OR lot.bids > 0 THEN
            INSERT INTO auction.auction_deposit (auction_id, user_id, required_amount, status, paid_at)
            VALUES (v_auction, u1, round(lot.start_price * 0.1), 'LOCKED', now() - interval '1 hour');
            IF u2 <> u1 THEN
                INSERT INTO auction.auction_deposit (auction_id, user_id, required_amount, status, paid_at)
                VALUES (v_auction, u2, round(lot.start_price * 0.1), 'LOCKED', now() - interval '1 hour');
            END IF;
        END IF;

        -- Lot đã kết thúc: chốt người thắng + giá búa như scheduler chốt phiên
        IF lot.kind = 'ENDED' AND lot.bids > 0 THEN
            UPDATE auction.auction
            SET winner_id = CASE WHEN lot.bids % 2 = 0 THEN u2 ELSE u1 END,
                hammer_price = lot.start_price + lot.inc * lot.bids,
                closed_at = v_end
            WHERE auction_id = v_auction;
        ELSIF lot.kind = 'ENDED' THEN
            UPDATE auction.auction SET closed_at = v_end WHERE auction_id = v_auction;
        END IF;
    END LOOP;
END $$;

COMMIT;
