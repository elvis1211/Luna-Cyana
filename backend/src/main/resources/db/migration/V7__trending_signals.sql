-- Migration: tín hiệu cho khối "Trending Lots" ở trang chủ Buyer.
--   Trending Score = 40% Bid Activity + 30% View Count + 20% Watchlist Adds + 10% Recent Growth
--   - Bid Activity / Recent Growth: tính từ trading.bid (đã có sẵn), chỉ cần thêm index theo thời gian.
--   - View Count: bảng mới auction.auction_view (mỗi lượt mở trang lot = 1 dòng).
--   - Watchlist Adds: bảng mới trading.watchlist (icon bookmark trên thẻ lot).

-- ---------------------------------------------------------------------
-- 1. Watchlist: user theo dõi auction (khoá chính ghép => mỗi user chỉ theo dõi 1 lần / auction)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trading.watchlist (
    user_id     BIGINT NOT NULL REFERENCES identity.users(user_id) ON DELETE CASCADE,
    auction_id  BIGINT NOT NULL REFERENCES auction.auction(auction_id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, auction_id)
);

-- Đếm số lượt thêm watchlist của một auction trong cửa sổ thời gian gần đây
CREATE INDEX IF NOT EXISTS idx_watchlist_auction_time ON trading.watchlist(auction_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 2. Lượt xem lot: lưu log từng lượt (không chỉ 1 con số cộng dồn) để tính theo cửa sổ thời gian,
--    nhờ đó lot cũ nhiều view không thắng mãi lot mới đang nổi.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS auction.auction_view (
    view_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    auction_id  BIGINT NOT NULL REFERENCES auction.auction(auction_id) ON DELETE CASCADE,
    user_id     BIGINT NOT NULL REFERENCES identity.users(user_id) ON DELETE CASCADE,
    viewed_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auction_view_auction_time ON auction.auction_view(auction_id, viewed_at DESC);
-- Phục vụ chống đếm trùng: "user này đã xem auction này trong N phút qua chưa?"
CREATE INDEX IF NOT EXISTS idx_auction_view_user_auction ON auction.auction_view(user_id, auction_id, viewed_at DESC);

-- ---------------------------------------------------------------------
-- 3. Bid: index theo (auction, thời gian) cho các phép đếm 24h / 48h / 7 ngày
--    (idx_bid_auction_amount hiện có chỉ phục vụ tìm bid cao nhất)
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_bid_auction_time ON trading.bid(auction_id, bid_time DESC);
