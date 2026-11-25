-- v0.8.2: Mua trên sàn thêm phương thức Ví Luna Cyana (WALLET) bên cạnh VNPAY và COD.
-- Nhóm thanh toán giỏ trả bằng ví được ghi PAID ngay khi đặt; đơn lưu payment_method_code = 'NEXUS_WALLET'.
ALTER TABLE commerce.checkout_group DROP CONSTRAINT IF EXISTS checkout_group_payment_method_check;
ALTER TABLE commerce.checkout_group ADD CONSTRAINT checkout_group_payment_method_check
    CHECK (payment_method IN ('VNPAY', 'COD', 'WALLET'));
