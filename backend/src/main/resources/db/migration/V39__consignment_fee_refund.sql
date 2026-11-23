-- Hoàn phí ký gửi khi Seller rút sau khi đã trả phí (quyết định 22/11/2026, bổ sung BR-CON-02):
-- Online đã trả phí, chưa xếp lịch: giữ 20% phí, hoàn 80% vào ví. Lưu số tiền để Seller và Finance đối chiếu.
ALTER TABLE ops.consignment
    ADD COLUMN fee_refund_amount   NUMERIC(15, 2) CHECK (fee_refund_amount IS NULL OR fee_refund_amount >= 0),
    ADD COLUMN fee_retained_amount NUMERIC(15, 2) CHECK (fee_retained_amount IS NULL OR fee_retained_amount >= 0),
    ADD COLUMN fee_refunded_at     TIMESTAMPTZ;
