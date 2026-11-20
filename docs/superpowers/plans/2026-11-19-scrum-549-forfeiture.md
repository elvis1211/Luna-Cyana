# SCRUM-549 — tịch thu cọc của winner không thanh toán

> Triển khai trực tiếp theo executing-plans; TDD trên PostgreSQL riêng và review độc lập trước khi push.

**Goal:** Xử lý một lần nghĩa vụ thanh toán quá hạn hoặc Buyer chủ động bỏ lô.

**Architecture:** CartExpiryScheduler quét cọc HELD kể cả không còn dòng giỏ. AuctionForfeitureService dùng chung cho scheduler và CartService.remove; mỗi phiên một transaction, cùng thứ tự khoá với checkout: Buyer → auction → deposit → wallet. ReputationService và AuditService tham gia transaction đó.

**Tech Stack:** Spring Boot, JDBC, PostgreSQL, Flyway, JUnit, Newman.

**Spec:** SCRUM-549, SCRUM-546, docs/Sprint rules/Sprint_5.md.

## Quyết định và ràng buộc

- Người dùng đã chốt: 70% cho Seller chỉ ghi sổ để quyết toán sau; không tự mở rộng ví Seller. Phần 30% sàn cũng ghi sổ riêng.
- Không chuyển winner hoặc tái mở phiên, không giao cho bidder thứ hai. Giữ auction ENDED; lưu settlement_status=NOT_COMPLETED tách khỏi trạng thái đấu giá.
- Không tạo order giả nếu Buyer chưa khởi tạo thanh toán. Order/payment đã có không bị gộp trạng thái với settlement.
- VNPay PENDING chưa biết kết quả thì chờ đối soát, không tự kết luận lỗi Buyer. SUCCESS/CLEARED không bị phạt. Không tự triển khai chính sách miễn phạt theo đề xuất chưa chốt.
- Hạn thanh toán đọc app.cart.payment-window-hours (24), chu kỳ app.cart.cleanup-interval-ms. Tỷ lệ Seller mặc định 70%, mức phạt mặc định 20 điểm, cấu hình có kiểm tra giá trị.
- Hai dòng phân bổ gắn auction, lưu tỷ lệ tại thời điểm tịch thu. Tiền NUMERIC(18,2): làm tròn phần Seller đến 2 chữ số HALF_UP; phần sàn bằng số cọc trừ phần Seller để không lệch tổng.
- Sổ tịch thu và phân bổ chỉ INSERT, có unique theo auction/deposit. Wallet ghi DEPOSIT_FORFEIT có auction_id; event uy tín dùng khoá idempotency theo auction.
- Kiểm tra chính winner, Seller qua inventory theo cách xác định chủ sở hữu hiện có. Không có/mơ hồ nhiều Seller thì dừng để sửa dữ liệu, không đoán người nhận.
- Không sửa README, migration cũ, rating 5 sao, API quyền hoặc các file seed của người dùng.

## Review focus

- Hai worker / xoá giỏ đồng thời: tiền, lịch sử uy tín, audit chỉ ghi một lần.
- Callback VNPay tới khi đã quá hạn nhưng vẫn đang chờ: không phạt nhầm.
- Ví thiếu tiền giữ, Seller không xác định, lỗi audit: rollback toàn bộ và cho phép thử lại.
- Giỏ không có sản phẩm hoặc đã bị dọn: vẫn xử lý cọc theo auction.
- Phiên đã trả tiền, cọc người thua, phiên ACTIVE/CANCELLED/UNSOLD: không áp dụng.

## Task 1 — tái hiện và triển khai

- [x] Thêm ForfeitureIntegrationTest qua scheduler/CartService có sẵn; xác nhận RED vì cọc còn HELD hoặc không chia tiền.
- [x] Thêm migration V32, sổ phân bổ và settlement_status, index và unique chống trùng.
- [x] Thêm repository/service dùng chung, cập nhật scheduler và đường xoá giỏ; loại bỏ hàm tịch thu cũ không chia cọc.
- [x] Test quá hạn, trước hạn, paid/pending/failed, xoá một/nhiều lô, rollback và chạy hai thread.

## Task 2 — hoàn tất

- [x] Chạy toàn bộ Maven suite và Newman Staff matrix trên DB QA riêng.
- [x] Review độc lập, kiểm tra main mới nhất / migration không đụng số.
- [x] Commit và push nhánh scrum-549, cung cấp title/MR và kết quả kiểm thử.

## Kết quả thực hiện

- Đã tái hiện cọc HELD không xử lý quá hạn và deadlock mua chéo bằng test PostgreSQL có barrier.
- 20 integration case tịch thu cọc; 60 test module đạt. Toàn bộ backend: 562 test, 0 lỗi, 0 skip.
- Newman Staff: 93 request, 134 assertion đạt. Frontend build và lint hai file thay đổi đạt; 5 kiểm tra ánh xạ trạng thái Seller đạt.
- Sửa khoá Buyer thành FOR NO KEY UPDATE, giữ tuần tự hoá ghi nhưng cho phép KEY SHARE của FK. Giao diện chỉ dùng xác nhận NOT_COMPLETED từ backend để hiển thị tịch thu.
- Review độc lập lần hai không còn điểm chặn. main ở b60de4f; migration mới V32 không đụng số hiện có.
