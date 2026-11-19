# Bước giá và chống chốt giá

Phiên tạo mới mặc định chọn 5% giá khởi điểm. AUCTION có quyền
`AUCTION.APPROVE` chọn 5, 10, 15 hoặc tỷ lệ tuỳ chỉnh từ 5 trở lên qua:

```http
POST /api/v1/staff/auctions/{auctionId}/bid-increment
Content-Type: application/json

{"bid_increment_percent": 7.5}
```

Thực hiện khi phiên mới đang `PENDING_REVIEW`, trước khi duyệt lên lịch.
API chi tiết Staff trả cả `bid_increment_percent` và `bid_increment`.
Tỷ lệ dùng đơn vị phần trăm (5 nghĩa là 5%), tối đa 4 chữ số thập phân.
Mức dưới 5 trả 400; phiên ACTIVE hoặc phiên cũ trả 409. Thao tác chọn
giữ khoá phiên và ghi audit `AUCTION_INCREMENT_SELECTED` trong cùng transaction.

Bước giá tính từ giá khởi điểm, độc lập giá cao nhất hiện tại. Giá trị thô
dưới 10.000 làm tròn lên bội 1.000; từ 10.000 làm tròn lên bội 10.000.
Ví dụ 1.020.000.000 × 5% = 51.000.000.

Migration V30 thêm `bid_increment_percent`, không default và không backfill.
Giá trị NULL đánh dấu phiên cũ, giữ cách tính 5% giá hiện tại và làm tròn
một chữ số có nghĩa. Phiên cũ không được chuyển chính sách qua API chọn tỷ lệ.

Bid hợp lệ tại thời điểm cách giờ kết thúc không quá cửa sổ cấu hình,
và trước giờ kết thúc, cộng thời lượng cấu hình vào **giờ kết thúc hiện tại**.
Không giới hạn lượt và không xét `extended_bidding`. Cấu hình:

| Thuộc tính | Biến môi trường | Mặc định |
| --- | --- | --- |
| `app.auction.anti-sniping.window` | `AUCTION_SNIPING_WINDOW` | `10m` |
| `app.auction.anti-sniping.extension` | `AUCTION_SNIPING_EXTENSION` | `3m` |

Bid, giờ kết thúc và audit `AUCTION_EXTENDED` cùng commit/rollback trong
transaction giữ khoá dòng phiên. Audit lưu người bid, giờ trước/sau, thời điểm
bid và số lần gia hạn. Bid gửi lại cùng idempotency key không gia hạn lần nữa.
Luồng auto-bid hiện có cũng áp dụng chính sách cho từng bid thực sự được lưu.
`AuctionChangedEvent` tiếp tục kích hoạt SSE sau commit; snapshot gửi giờ kết
thúc mới qua `end_time` và `auction_end_time`.

Kiểm thử unit/controller nằm trong các test BidIncrements, BidSafeguards,
AuctionAntiSniping, BidIdempotency, StaffAuctionService và StaffAuctionSecurity.
`BidPolicyIntegrationTest` kiểm tra migration, hai request đồng thời,
rollback bid/giờ/audit và bid ngoài cửa sổ trên PostgreSQL riêng. Test này chỉ
chạy khi có `AUCTION_TEST_DB_URL`, dùng user `auction_test`, password rỗng;
database phải dành riêng cho test vì fixture được commit để kiểm tra concurrency.

```powershell
$env:AUCTION_TEST_DB_URL='jdbc:postgresql://127.0.0.1:55439/auction_policy_test'
cd backend
mvn '-Dtest=BidPolicyIntegrationTest' test
```

Yêu cầu trực tiếp của ticket là chuẩn triển khai; mã AT-12/AT-13 trong các
tài liệu tham chiếu không đồng nhất với ticket này.
