-- Seed: tín hiệu View / Watchlist để test khối Trending Lots (chạy SAU migration V7 và sau seed_active&upcoming_auctions.sql).
-- Mỗi (user x auction ACTIVE) nhận 1–11 lượt xem rải trong 6 ngày qua; ~40% cặp được thêm vào watchlist.
-- Số liệu ngẫu nhiên nên mỗi lần chạy sẽ ra thứ hạng Trending khác nhau. Chạy lại được (watchlist có ON CONFLICT).

INSERT INTO auction.auction_view (auction_id, user_id, viewed_at)
SELECT a.auction_id, u.user_id, now() - (random() * interval '6 days')
FROM auction.auction a
CROSS JOIN identity.users u
CROSS JOIN LATERAL generate_series(1, 1 + (random() * 10)::int) g
WHERE a.status = 'ACTIVE';

INSERT INTO trading.watchlist (user_id, auction_id, created_at)
SELECT u.user_id, a.auction_id, now() - (random() * interval '6 days')
FROM auction.auction a
CROSS JOIN identity.users u
WHERE a.status = 'ACTIVE' AND random() < 0.4
ON CONFLICT DO NOTHING;
