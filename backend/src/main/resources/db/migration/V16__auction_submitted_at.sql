-- Thời điểm seller gửi phiên cho Staff duyệt (tạo mới kèm gửi duyệt, hoặc gửi lại sau khi bị từ chối / sửa phiên đã duyệt).
-- Hàng chờ duyệt xếp theo cột này; created_at không đủ vì phiên có thể là bản nháp lâu rồi mới gửi.
ALTER TABLE auction.auction
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

-- Dữ liệu cũ: phiên đang chờ duyệt, đã bị từ chối hoặc đã qua duyệt (reviewed_at có giá trị) chắc chắn từng được gửi,
-- lấy created_at làm mốc gần đúng. Bản nháp và phiên chưa từng qua duyệt giữ NULL.
UPDATE auction.auction
SET submitted_at = created_at
WHERE submitted_at IS NULL
  AND (status IN ('PENDING_REVIEW', 'REJECTED') OR reviewed_at IS NOT NULL);

-- Phục vụ hàng chờ: lọc status rồi xếp theo submitted_at, auction_id
CREATE INDEX IF NOT EXISTS idx_auction_review_queue
    ON auction.auction (status, submitted_at, auction_id)
    WHERE status IN ('PENDING_REVIEW', 'REJECTED');
