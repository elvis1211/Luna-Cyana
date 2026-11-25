-- Staff Đấu giá giữ được nhiều bản nháp phiên cùng lúc (lưu nháp phiên này rồi soạn phiên khác).
-- Trước đây mỗi người chỉ có một bản nháp (uq_auction_session_one_draft).
DROP INDEX IF EXISTS ops.uq_auction_session_one_draft;
CREATE INDEX IF NOT EXISTS ix_auction_session_drafts ON ops.auction_session (created_by, updated_at DESC) WHERE status = 'DRAFT';
