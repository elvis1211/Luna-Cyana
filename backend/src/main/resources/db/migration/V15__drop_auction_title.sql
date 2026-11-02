-- Phiên đấu giá không còn tiêu đề riêng, luôn hiển thị tên sản phẩm.
ALTER TABLE auction.auction
    DROP COLUMN IF EXISTS title;
