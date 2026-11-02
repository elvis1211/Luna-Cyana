-- Kiểm duyệt đấu giá: seller gửi duyệt -> PENDING_REVIEW; Staff duyệt -> SCHEDULED hoặc từ chối -> REJECTED.
-- Cột status là VARCHAR không có CHECK nên không cần đổi; các phiên đã có giữ nguyên trạng thái.
ALTER TABLE auction.auction
    ADD COLUMN reject_reason TEXT,
    ADD COLUMN reviewed_by   BIGINT REFERENCES identity.users(user_id),
    ADD COLUMN reviewed_at   TIMESTAMPTZ;

CREATE INDEX idx_auction_pending_review ON auction.auction (created_at) WHERE status = 'PENDING_REVIEW';
