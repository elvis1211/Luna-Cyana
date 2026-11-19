-- Local QA only. Add dedicated fixtures; never modify existing auctions.
-- Run once. Re-running keeps existing demo auctions and bids intact.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $seed$
DECLARE
    seller_id bigint;
    uid bigint;
    wid bigint;
    warehouse bigint;
    category bigint;
    pid bigint;
    aid bigint;
    credit numeric;
    demo record;
BEGIN
    SELECT user_id INTO seller_id FROM identity.users WHERE user_mail='seller@gmail.com';
    IF seller_id IS NULL THEN RAISE EXCEPTION 'Missing demo seller'; END IF;
    SELECT min(warehouse_id) INTO warehouse FROM catalog.warehouse;
    SELECT min(category_id) INTO category FROM catalog.category WHERE status='ACTIVE';

    INSERT INTO identity.users(user_name,user_mail,password,is_verified,is_locked)
    VALUES ('buyer.bidpolicy','buyer2@nexus.test',crypt('Abc@1234',gen_salt('bf',10)),true,false),
           ('staff.bidpolicy','staff.auction@nexus.test',crypt('Abc@1234',gen_salt('bf',10)),true,false)
    ON CONFLICT (user_mail) DO NOTHING;
    INSERT INTO identity.role_user(user_id,role_id)
    SELECT u.user_id,r.role_id FROM identity.users u CROSS JOIN identity.role r
    WHERE (u.user_mail='buyer2@nexus.test' AND r.role_name='BUYER')
       OR (u.user_mail='staff.auction@nexus.test' AND r.role_name='STAFF')
    ON CONFLICT DO NOTHING;
    INSERT INTO identity.staff_group_member(user_id,group_code)
    SELECT user_id,'AUCTION' FROM identity.users WHERE user_mail='staff.auction@nexus.test'
    ON CONFLICT DO NOTHING;

    FOR uid IN SELECT user_id FROM identity.users WHERE user_mail IN ('buyer@gmail.com','buyer2@nexus.test') LOOP
        INSERT INTO commerce.wallet(user_id,balance,held_balance) VALUES (uid,0,0)
        ON CONFLICT (user_id) DO NOTHING;
        SELECT wallet_id,greatest(0,1000000000-balance) INTO wid,credit
        FROM commerce.wallet WHERE user_id=uid FOR UPDATE;
        IF credit > 0 THEN
            UPDATE commerce.wallet SET balance=balance+credit WHERE wallet_id=wid;
            INSERT INTO commerce.wallet_transaction(wallet_id,transaction_type,amount,status)
            VALUES(wid,'TOPUP',credit,'SUCCESS');
        END IF;
    END LOOP;

    FOR demo IN SELECT * FROM (VALUES
        ('BID-POLICY-LATE','TEST bước giá 51 triệu - Gia hạn phút cuối','ACTIVE',5),
        ('BID-POLICY-OUTSIDE','TEST bước giá 51 triệu - Ngoài cửa sổ gia hạn','ACTIVE',120),
        ('BID-POLICY-SELECT','TEST AUCTION chọn tỷ lệ bước giá','PENDING_REVIEW',1440)
    ) AS d(sku,title,state,minutes_left) LOOP
        IF EXISTS(SELECT 1 FROM catalog.inventory WHERE sku=demo.sku) THEN CONTINUE; END IF;
        INSERT INTO catalog.product(category_id,product_name,description,price,status,review_status,sales_channel)
        VALUES(category,demo.title,'Dữ liệu demo riêng để kiểm thử BR-BID-04 và anti-sniping.',1020000000,'ACTIVE','APPROVED','CONSIGNMENT')
        RETURNING product_id INTO pid;
        INSERT INTO catalog.product_image(product_id,image_url,is_primary,display_order)
        VALUES(pid,'/images/1.png',true,0);
        INSERT INTO catalog.inventory(user_id,warehouse_id,product_id,sku,total_quantity)
        VALUES(seller_id,warehouse,pid,demo.sku,1);
        INSERT INTO auction.auction(product_id,start_time,end_time,start_price,bid_increment,bid_increment_percent,
                                    reserve_price,status,extended_bidding,submitted_at)
        VALUES(pid,CASE WHEN demo.state='ACTIVE' THEN now()-interval '1 hour' ELSE now()+interval '12 hours' END,
               now()+make_interval(mins=>demo.minutes_left),1020000000,51000000,5,
               1020000000,demo.state,false,now()) RETURNING auction_id INTO aid;
        RAISE NOTICE '% -> auction %',demo.sku,aid;
    END LOOP;
END $seed$;
COMMIT;

SELECT a.auction_id,i.sku,p.product_name,a.status,a.end_time,a.bid_increment
FROM auction.auction a JOIN catalog.product p USING(product_id)
JOIN catalog.inventory i USING(product_id) WHERE i.sku LIKE 'BID-POLICY-%'
ORDER BY a.auction_id;
