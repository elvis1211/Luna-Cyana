# SCRUM-548 — Mua ngay trong phòng đấu giá

POST `/api/v1/auctions/{auctionId}/buy-now` giữ nguyên hợp đồng frontend. Buyer cần cọc LOCKED, phiên ACTIVE đang mở, có spot_price cao hơn giá hiện tại và không phải sản phẩm của chính mình. Chính sách Seller/Staff/Admin giữ như các API đặt giá hiện có.

## Sau khi chốt

- Ghi đúng một bid VALID tại spot_price, rồi chốt cùng transaction qua AuctionCloseService. Các API bid log, bids/me, summary và màn thanh toán dùng được kết quả này; bidder từng dẫn đầu không bị báo thắng nhầm.
- Winner và hammer_price lưu trên auction; end_time chuyển sang thời điểm Mua ngay, mở cửa sổ thanh toán theo app.cart.payment-window-hours (mặc định 24).
- Cọc winner chuyển HELD, chưa trừ tiền hàng; cọc người khác hoàn về balance và có DEPOSIT_REFUND. Cart/checkout tiếp tục dùng luồng hiện tại, bao gồm VAT và ship khi thanh toán.
- `buy_now_deposit_applied` chụp số cọc khi mua. Gửi lại cùng key/cùng Buyer không sinh bid hoặc hoàn tiền lặp; giá và số cọc trả về không bị tính lại sau khi cọc CLEARED/FORFEITED. Key khác sau đóng nhận 410.
- Nếu hoàn cọc thất bại, toàn bộ transaction rollback: không có bid mua, winner, snapshot hoặc trạng thái ENDED bị lưu dở.

## Tranh chấp và phân quyền

Đặt giá, Mua ngay, đăng ký cọc đều dùng AuctionBidLock. Register lấy khoá auction trước khi xác nhận ACTIVE/SCHEDULED và trước khoá ví. Nếu register đi trước, close nhìn thấy cọc để hoàn; nếu close đi trước, register đọc ENDED và từ chối mà không giữ tiền.

Bid chạm/vượt spot khi Mua ngay còn khả dụng trả `BUY_NOW_CONFIRM_REQUIRED` trước kiểm tra bước giá hoặc đang dẫn đầu. Route mới nằm trong STAFF_BLOCKED_ENDPOINTS; Seller vẫn bị @BlockSeller chặn, ngoại lệ Admin giữ nguyên theo chính sách chung.

## Migration và kiểm thử

Migration của tính năng là **V33**, sau V32 tịch thu cọc đã merge từ SCRUM-549; không sửa migration của main. Không tự repair Flyway/checksum trên database đang sử dụng. DB thử nghiệm riêng từng chạy V32 cũ của nhánh buy-now cần được đồng bộ migration với main trước khi dùng nhánh đã sửa.

`BuyNowFlowIntegrationTest` cần BUY_NOW_TEST_DB_URL trỏ DB QA riêng vì test tranh chấp và rollback có commit fixture. Kiểm thử luồng WON/room/cart/checkout, giá spot/next step, quyền Staff, replay sau CLEARED/FORFEITED, hai thread đăng ký/đóng phiên, rollback khi hoàn cọc lỗi. Các test Mua ngay gốc, bid, cọc, tịch thu và bộ Newman Staff chạy cùng trước khi push.

MR !103; Jira SCRUM-548. Không thay UI hoặc README, không thay quy tắc chia cọc/uy tín của SCRUM-549.
