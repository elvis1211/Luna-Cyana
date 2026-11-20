# MR !103 / SCRUM-548 — hoàn thiện Mua ngay

> Thực hiện trực tiếp theo executing-plans, dùng regression test PostgreSQL và review độc lập trước push.

**Goal:** Đủ điều kiện merge luồng Mua ngay với main mới nhất, không làm hỏng cart/payment/cọc.

**Architecture:** Giữ AuctionBidLock và AuctionCloseService làm điểm khoá/chốt chung; ghi bid mua tại spot_price để các API lịch sử và UI thanh toán hiện tại đọc đúng. Chụp số cọc áp dụng vào auction để retry không phụ thuộc trạng thái cọc sau thanh toán. Đăng ký cọc cũng lấy cùng khoá auction trước ví. Không thay DTO hay frontend/README.

**Spec:** SCRUM-548, Sprint_5.md và sáu lỗi đã tái hiện trong review !103.

## Các bước

- [x] Đổi migration chưa merge của MR từ V32 sang V33, giữ V32 của main nguyên vẹn; build clean để không giữ resource V32 cũ.
- [x] Thêm BuyNowFlowIntegrationTest: winner mới vào WON/room/cart/checkout, bidder cũ LOST, xác nhận spot trước bước giá và chặn leading, chặn Staff, snapshot idempotency, race đăng ký cọc.
- [x] Ghi bid VALID ở giá spot trước đóng; giá hiện tại dùng cả start_price khi chưa có bid.
- [x] Lưu buy_now_deposit_applied khi chốt; replay đọc snapshot, không đọc trạng thái HELD/CLEARED/FORFEITED để tính lại.
- [x] Đưa kiểm tra BUY_NOW_CONFIRM_REQUIRED trước next minimum và highest-bidder guard.
- [x] Thêm route vào chính sách Staff bị chặn, giữ ngoại lệ Admin và các role khác như hiện tại.
- [x] Register dùng AuctionBidLock trước đọc trạng thái và khoá ví, không còn nhận cọc dựa trên ACTIVE đã cũ.
- [x] Chạy test module, toàn bộ backend và Newman Staff trên database QA riêng; kiểm tra migration từ main đã có V32.
- [x] Review độc lập, fetch mới nhất, commit và push HEAD vào buy-now; không tự merge main.

## Review focus

- Một lượt Mua ngay chỉ sinh một bid và một quyết định, kể cả gửi lại key sau khi đã trả tiền.
- Đăng ký cọc thắng khoá trước thì được hoàn khi Mua ngay; Mua ngay thắng khoá trước thì register bị từ chối mà không giữ tiền.
- Refund lỗi phải rollback cả bid, winner, số cọc chụp và kết quả phiên.
- Bid chỉ chạm spot nhưng chưa đủ bước giá vẫn phải nhận mã xác nhận, không bị ghi như bid thường.
- Giữ nguyên cơ chế tiền cọc và tịch thu của SCRUM-549, không sửa migration đã vào main.

## Kiểm chứng

- Đã tái hiện lỗi Flyway V32 và các ca sai luồng/quyền trước sửa; bộ regression mới có 10 ca, bao gồm rollback thực ngoài transaction của test.
- Test module ban đầu: 60 đạt. Toàn bộ backend bản cuối: 584 test, 0 failure, 0 error, 0 skip.
- Newman Staff: 93 request, 134 assertion đạt.
- Đóng hai context integration Mua ngay sau class để không giữ hết pool PostgreSQL trong bộ test chung; không đổi cấu hình database hoặc pool production.
- Review độc lập không còn điểm chặn; main 9184b7f và source 05692f3 đã được ghép trước kiểm chứng. README và UI giữ nguyên.
