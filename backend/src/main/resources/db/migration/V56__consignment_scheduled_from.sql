-- Sửa phiên đã lên lịch (trước khi khóa 24 giờ): gỡ một lô ra khỏi phiên thì hồ sơ ký gửi phải về đúng trạng thái
-- trước khi được xếp phiên (FEE_PAID / VERIFIED / UNSOLD kèm yêu cầu đấu giá lại). Lưu lại trạng thái đó lúc xếp phiên.
ALTER TABLE ops.consignment ADD COLUMN IF NOT EXISTS scheduled_from_status varchar(30);
ALTER TABLE ops.consignment ADD COLUMN IF NOT EXISTS scheduled_from_relist jsonb;
