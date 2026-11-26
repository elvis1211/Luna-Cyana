-- Giỏ hàng của buyer@gmail.com có 2 lô đã đấu giá thắng, đang chờ thanh toán.
-- Phiên kết thúc 1 giờ trước => còn ~23h trong hạn thanh toán (app.cart.payment-window-hours = 24).
-- Sản phẩm 525 (Seiko 5 Sports) và 530 (Montblanc Meisterstück): đã duyệt, còn tồn kho, chưa từng đấu giá/đặt hàng.
BEGIN;

DO $$
DECLARE
  v_buyer   bigint;
  v_cart    bigint;
  v_auction bigint;
  lot record;
BEGIN
  SELECT user_id INTO v_buyer FROM identity.users WHERE user_mail = 'buyer@gmail.com';
  IF v_buyer IS NULL THEN RAISE EXCEPTION 'buyer@gmail.com not found'; END IF;

  SELECT cart_id INTO v_cart FROM commerce.cart WHERE user_id = v_buyer ORDER BY cart_id LIMIT 1;
  IF v_cart IS NULL THEN
    INSERT INTO commerce.cart(user_id) VALUES (v_buyer) RETURNING cart_id INTO v_cart;
  END IF;

  -- Chạy lại được: xoá dữ liệu do lần chạy trước tạo ra (phiên ENDED buyer thắng, chưa có đơn/cọc/thanh toán)
  -- rồi tạo mới với thời gian hiện tại, để hạn thanh toán luôn còn ~23h.
  DELETE FROM trading.cart_product WHERE product_id IN (525, 530);
  DELETE FROM trading.bid b USING auction.auction a
   WHERE b.auction_id = a.auction_id AND a.product_id IN (525, 530) AND a.winner_id = v_buyer AND a.status = 'ENDED'
     AND NOT EXISTS (SELECT 1 FROM trading.order_product op WHERE op.auction_id = a.auction_id)
     AND NOT EXISTS (SELECT 1 FROM commerce.auction_settlement s WHERE s.auction_id = a.auction_id)
     AND NOT EXISTS (SELECT 1 FROM auction.auction_deposit d WHERE d.auction_id = a.auction_id);
  DELETE FROM auction.auction a
   WHERE a.product_id IN (525, 530) AND a.winner_id = v_buyer AND a.status = 'ENDED'
     AND NOT EXISTS (SELECT 1 FROM trading.bid b WHERE b.auction_id = a.auction_id);

  FOR lot IN SELECT * FROM (VALUES
      (525::bigint, 5000000::numeric, 6800000::numeric),
      (530::bigint, 7000000::numeric, 9200000::numeric)
    ) AS t(product_id, start_price, hammer)
  LOOP
    INSERT INTO auction.auction(product_id, start_time, end_time, bid_increment, start_price, status,
                                winner_id, hammer_price, closed_at, extended_bidding, service_type, submitted_at)
    VALUES (lot.product_id, now() - interval '2 days', now() - interval '1 hour', 100000, lot.start_price, 'ENDED',
            v_buyer, lot.hammer, now() - interval '1 hour', true, 'ONLINE', now() - interval '3 days')
    RETURNING auction_id INTO v_auction;

    INSERT INTO trading.bid(user_id, auction_id, bid_amount, bid_time, status)
    VALUES (v_buyer, v_auction, lot.start_price, now() - interval '1 day', 'VALID'),
           (v_buyer, v_auction, lot.hammer,      now() - interval '2 hours', 'VALID');

    INSERT INTO trading.cart_product(cart_id, product_id, auction_id, quantity, unit_price, is_selected)
    VALUES (v_cart, lot.product_id, v_auction, 1, lot.hammer, true);
  END LOOP;
END $$;

COMMIT;
