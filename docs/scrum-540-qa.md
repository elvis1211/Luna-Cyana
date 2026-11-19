# SCRUM-540 — dữ liệu và cấu hình QA

Không sửa README hoặc migration cũ. Dùng database phát triển riêng; không xoá bảng audit để đặt lại dữ liệu.

## Seed

Sau khi backend chạy Flyway, từ thư mục gốc repository:

```powershell
psql -h localhost -p 5432 -U postgres -d Nexus -v ON_ERROR_STOP=1 -f 'seed data/seed_data_all_tables.sql'
psql -h localhost -p 5432 -U postgres -d Nexus -v ON_ERROR_STOP=1 -f 'seed data/seed_active&upcoming_auctions.sql'
```

Seed FC tạo 20 lot; mỗi người có bid trong một lot ACTIVE có đúng một cọc LOCKED bằng `DepositAmounts` hiện tại (10% khởi điểm, làm tròn lên 10.000). Chưa đổi quy tắc làm tròn cọc đang chờ BA. Seed bù đúng số dư thiếu bằng giao dịch TOP_UP rồi chuyển tiền sang held_balance bằng DEPOSIT_LOCK. Đây là cấp vốn mẫu trong DB QA, không phải tiền thanh toán từ VNPay.

Chạy lại giữ nguyên lot/bid, sửa cọc FC ACTIVE bị thiếu/PENDING và điều chỉnh chênh lệch cọc LOCKED nếu sai số tiền. Không đưa phiên đã đóng hoặc cọc đã HELD/REFUNDED/FORFEITED về LOCKED. Không cộng/trừ tiền hai lần. Các phiên ENDED của seed tổng vẫn giữ trạng thái cọc theo vòng đời, không ép thành LOCKED.

Kiểm tra trên **DB QA dùng để thử nghiệm**, sau khi chạy seed tổng:

```powershell
psql -h localhost -p 5432 -U postgres -d nexus_qa -v ON_ERROR_STOP=1 -f backend/src/test/sql/scrum540_seed_assertions.sql
```

## Nạp ví cho Buyer mới

`app.wallet.topup-enabled` mặc định **false**. Profile `dev` và `test` bật bằng cấu hình; biến môi trường `WALLET_TOPUP_ENABLED=false` tắt lại được. Cờ bật không thay thế việc cấu hình VNPay hợp lệ. Không nhúng token/secret nhà cung cấp vào Git.

Đặt các biến trong **cùng terminal chạy backend** (điền thông tin sandbox của nhóm):

```powershell
$env:SPRING_PROFILES_ACTIVE='dev'
$env:WALLET_TOPUP_ENABLED='true'
$env:VNPAY_TMN_CODE='<mã terminal sandbox>'
$secret = Read-Host 'VNPay sandbox hash secret' -AsSecureString
$env:VNPAY_HASH_SECRET=([System.Net.NetworkCredential]::new('', $secret)).Password
$env:VNPAY_RETURN_URL='http://localhost:1000/buyer/payment'
$env:VNPAY_TOPUP_RETURN_URL='http://localhost:1000/buyer/wallet'
mvn.cmd -f backend/pom.xml spring-boot:run
```

Đăng ký/đăng nhập Buyer → Ví → nạp bằng VNPay sandbox → xác nhận thanh toán → đăng ký cọc phiên → đặt bid. Ví mới bằng 0 vẫn bị từ chối cọc cho đến khi callback thanh toán hợp lệ được ghi nhận. Tạo URL thanh toán không tự cộng tiền. Callback và đăng ký cọc gửi lại không cộng/trừ hai lần.

Với profile `test`, cấp datasource và JWT secret qua cấu hình môi trường test; file application-test.yml chỉ bật chức năng nạp ví. Sandbox chưa cấu hình hoặc ví không ACTIVE/VND thì `topupEnabled` vẫn false. Không có phương thức nạp tiền giả qua API.

## Khách và REVIEW

- Khách gọi GET `/api/v1/auction/{id}/detail`, `/api/v1/auction/detail/{id}` hoặc route công khai hiện có `/api/v1/auction/auction_detail/{id}`. Chi tiết khách không có `bid_history`, giá reserve hoặc thông tin quyết định nội bộ. DRAFT/PENDING_REVIEW/REJECTED trả 404.
- GET lịch sử bid và `/api/v1/bids/me` vẫn yêu cầu đăng nhập. Các API ghi không được mở cho khách.
- Seller tạo sản phẩm → tải đủ ảnh lên Nexus → nộp duyệt; hàng đợi REVIEW lấy `seller_name` từ inventory của sản phẩm.
- Seeder Staff vẫn chỉ chạy khi `app.seed.staff.enabled=true`. Fixture thiếu chủ được gắn Seller QA `seller.scrum540@nexus.test`; chạy lại không thay chủ thật hoặc nhân đôi inventory.

## Kiểm thử

Các test `QaAuctionVisibilityIntegrationTest`, `WalletTopupConfigurationTest`, `QaBuyerAndSellerFlowIntegrationTest` kiểm tra quyền khách, mặc định tắt nạp ví, callback ký hợp lệ + idempotency → khoá cọc → bid, Seller tải ảnh/nộp duyệt và tên ở hàng đợi. Chữ ký trong test dùng khoá QA tự tạo; không đại diện giao dịch sandbox đã được VNPay chấp nhận.

Chạy Maven trên DB QA riêng và chạy lại Newman theo `docs/staff-testing.md`. Không chạy integration tests trên database chứa dữ liệu cần giữ.
