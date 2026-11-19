# SCRUM-549 — xử lý cọc của người thắng không thanh toán

## Luồng và giới hạn

`CartExpiryScheduler.cleanup()` chạy theo cấu hình và quét phiên ENDED đã có winner, cọc HELD, hết `end_time + payment-window-hours`. Truy vấn độc lập với giỏ: Buyer chưa thêm sản phẩm hoặc dòng giỏ đã bị dọn vẫn được xử lý.

Job gọi `AuctionForfeitureService.expire(auctionId)`, mỗi phiên một transaction riêng. Xoá lô qua CartService gọi `decline(buyerId, auctionId)`, dùng cùng logic và tham gia transaction của giỏ. Xoá nhiều lô giữ tính toàn bộ-hoặc-không: một lô lỗi sẽ rollback tất cả thay đổi.

Mỗi lần tịch thu hợp lệ:

1. Kiểm tra lại chính winner, trạng thái phiên, cọc và thanh toán sau khi khoá.
2. Trừ toàn bộ cọc khỏi held_balance của ví Buyer; balance không bị trừ thêm. Ghi một wallet_transaction DEPOSIT_FORFEIT có auction_id.
3. Chuyển cọc FORFEITED; ghi sổ tịch thu và đúng hai dòng phân bổ, mặc định Seller 70% và sàn 30%.
4. Gọi ReputationService.changeScore cho BUYER, mặc định −20; event key `auction-forfeiture:<auctionId>`. Không đụng điểm SELLER hoặc rating thang 5.
5. Lưu settlement_status=NOT_COMPLETED; giữ auction ENDED, winner_id và bid cũ. Không chọn người trả giá thứ hai hoặc tự mở lại phiên.
6. Gỡ các dòng giỏ gắn đúng auction, vô hiệu checkout còn ready có chứa lô đó (status failed). Không tạo order giả nếu Buyer chưa bắt đầu trả tiền.
7. Gọi AuditService.record trong cùng transaction, action DEPOSIT_FORFEITED; triggered_by=SYSTEM hoặc BUYER.

Theo lựa chọn của người dùng, khoản Seller chỉ **ghi sổ chờ quyết toán**, chưa cộng vào ví Seller. Phần sàn cũng có sổ riêng; không tạo tài khoản ví giả. S-28/module quyết toán có thể đọc hai bảng mới bằng auction_id. Ticket này không tạo API giải ngân hoặc thông báo/nhắc nợ.

## Thanh toán và chống chạy đua

- SUCCESS, CLEARED hoặc order đã trả tiền không bị tịch thu, kể cả dữ liệu cũ còn ghi HELD không nhất quán.
- VNPAY PENDING chưa xác định kết quả được giữ để IPN/job đối soát xử lý. Đây không phải tự áp dụng quy tắc miễn phạt do lỗi gateway: chưa kết luận Buyer vi phạm khi chưa có kết quả thanh toán. Khi gateway xác nhận thất bại cuối cùng, job có thể xử lý khoản quá hạn ở lần tiếp theo.
- Thứ tự khoá tương thích checkout: Buyer → auction → deposit → inventory → wallet. Khoá Buyer dùng FOR NO KEY UPDATE: vẫn tuần tự hoá các thao tác giỏ/thanh toán/nạp ví nhưng không chặn KEY SHARE của FK người nhận, tránh deadlock khi hai tài khoản vừa Buyer vừa Seller mua chéo nhau.
- Primary key theo auction, unique deposit và unique wallet-forfeit/auction chặn ghi trùng. Hai worker hoặc job chạy lại không trừ tiền/điểm hai lần.
- Lỗi audit, uy tín, thiếu ví/tiền giữ hoặc không xác định duy nhất Seller sẽ rollback cả lần xử lý. Scheduler log auction ID và thử lại; không bỏ cọc của phiên khác vì một phiên lỗi.
- Hai kho của cùng Seller là hợp lệ; nhiều chủ sở hữu khác nhau không được tự suy đoán người nhận tiền.

## Schema và hợp đồng cho module tiếp theo

Migration mới V32, không sửa migration cũ:

- `commerce.deposit_forfeiture`: auction_id, deposit_id, buyer_id, seller_id, amount, seller_share_percent, penalty_points, reason, forfeited_at.
- `commerce.deposit_forfeiture_entry`: hai dòng SELLER và PLATFORM. beneficiary_user_id là Seller cho dòng SELLER; NULL cho PLATFORM.
- Hai bảng có trigger chống UPDATE, DELETE và TRUNCATE. Tiền theo NUMERIC(18,2); phần Seller làm tròn HALF_UP đến 2 chữ số, phần sàn lấy số cọc trừ phần Seller để tổng luôn đúng.
- `commerce.wallet_transaction.auction_id` và unique index riêng cho DEPOSIT_FORFEIT.
- `auction.auction.settlement_status`: NOT_COMPLETED khi nghĩa vụ đã đóng do tịch thu; API Seller trả trường đã có trong DTO. Giao diện chỉ hiển thị tịch thu khi backend xác nhận, không suy từ đồng hồ máy người dùng.

Không tự chia lại các cọc **đã FORFEITED trước migration**: cần kế hoạch đối soát dữ liệu cũ riêng để tránh trả tiền/trừ điểm lặp. Migration không chứa seed hoặc thay đổi số dư hiện có.

## Cấu hình

| Thuộc tính | Mặc định | Biến môi trường |
| --- | --- | --- |
| app.cart.payment-window-hours | 24 | CART_PAYMENT_WINDOW_HOURS |
| app.cart.cleanup-interval-ms | 60000 | CART_CLEANUP_INTERVAL_MS |
| app.cart.cleanup-initial-delay-ms | 10000 | CART_CLEANUP_INITIAL_DELAY_MS |
| app.cart.forfeiture.seller-share-percent | 70 | CART_FORFEIT_SELLER_PERCENT |
| app.cart.forfeiture.penalty-points | 20 | CART_FORFEIT_PENALTY_POINTS |

Giá trị tỷ lệ và mức phạt được chụp vào sổ khi xử lý, không tính lại lịch sử bằng cấu hình mới. Không thay đổi mặc định 70/30 hoặc −20 ở môi trường nhóm nếu chưa chốt lại nghiệp vụ.

## Kiểm chứng

`ForfeitureIntegrationTest` cần FORFEIT_TEST_DB_URL trỏ PostgreSQL QA riêng: test có commit và tạo audit/sổ chỉ thêm, không chạy trên DB phát triển đang dùng. Cấu hình tài khoản VNPAY trong test chỉ dùng ký callback nội bộ; không gọi cổng thanh toán bên ngoài. Bộ test bao phủ job lặp/song song, mua chéo, xoá giỏ, thời hạn cấu hình, chia tiền lẻ, hai kho, Seller không rõ, rollback và callback có chữ ký thật.

Trên backend: `mvn test` khi đã cấu hình các URL DB QA cho các integration test của dự án. Trên frontend: `npm run build`. Trước merge chạy lại `backend/src/test/postman/nexus-staff-matrix.json` theo `docs/staff-testing.md`.

Jira: SCRUM-549; phụ thuộc SCRUM-540 và SCRUM-546 đã ở main. README giữ nguyên.
