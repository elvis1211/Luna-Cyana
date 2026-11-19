# Báo cáo kiểm thử toàn hệ thống: luồng, API và business rules

Ngày test: 16/11/2026 · Nhánh: `UIProject` (đã gồm `origin/main` mới nhất) · Đối chiếu với `docs/business-rules.md` v0.6.

Chi tiết riêng từng phần: [BUYER_BACKEND_GAPS.md](BUYER_BACKEND_GAPS.md), [SELLER_BACKEND_GAPS.md](SELLER_BACKEND_GAPS.md), [STAFF_BACKEND_GAPS.md](STAFF_BACKEND_GAPS.md).

## Cách test

1. **Đối chiếu API tĩnh:** script đọc mọi lệnh `request('METHOD', path)` trong `frontend/src/services` (trừ mock) và mọi `@…Mapping` trong 27 controller backend. Kết quả: frontend gọi **192** endpoint, backend có **105**, **93** lời gọi không có endpoint tương ứng.
2. **Chạy thật:** backend với database QA mới (`nexus_full_qa`), seeder Staff, nạp cả 3 file trong `seed data/`. Frontend chạy `VITE_USE_MOCK_API=false`. Đăng nhập lần lượt Guest, `buyer@gmail.com`, `seller@gmail.com`, 5 tài khoản `staff.*@nexus.test`, `admin@nexus.test` và mở **75 trang**. Ghi lại lỗi console và mọi response API ≥ 400.
3. **Newman** `nexus-staff-matrix.json`: **93/93 request, 134/134 kiểm tra đạt** (chỉ phủ phân quyền Staff, task, duyệt sản phẩm, audit).
4. **Business rules:** đọc các quy tắc **Đã chốt** (AUTH, INV, MOD, FP/FIX, PAY, SHIP, CAN, RET, AUC, BID, DEP, RES, REP, CON) và kiểm tra code backend, kèm vài lời gọi API thật.

Mức độ: 🔴 chặn luồng / sai quy tắc đã chốt · 🟡 sai một phần, cần sửa · ⚪ nhỏ.

---

## 1. Lỗi frontend phát hiện khi chạy thật (sửa được ngay, không cần backend)

> **Cập nhật 19/11/2026:** 4 lỗi đánh dấu ✅ đã sửa ở frontend và kiểm tra lại với backend thật (`VITE_USE_MOCK_API=false`). Cùng đợt còn sửa: route `/staff/*` kiểm tra nhóm Staff, Việt hoá mô tả 5 nhóm, bỏ thẻ "ISO/IEC 27001" viết cứng.

| Mức | Trang | Lỗi | Nguyên nhân |
|---|---|---|---|
| ✅ | `/buyer/history` | **Trang sập** (React ErrorBoundary: `Cannot read properties of undefined (reading 'cls')`) | Backend trả `deposit.status = "PENDING"` khi bid chưa có cọc; `DEPOSIT_VIEW` trong `BuyerBidHistoryPage.tsx:44` không có `PENDING`. **Đã sửa:** thêm `PENDING` ("Chưa có cọc") và giá trị dự phòng cho trạng thái lạ |
| ✅ | `/admin/dashboard` | "Không tải được dữ liệu điều hành. Invalid pagination" | Gọi `GET /admin/staff?size=200`, backend giới hạn `MAX_SIZE = 100` (`StaffGroupService.java:42`). Cũng bị ở `AdminPermissionsPage.tsx:63`, `AdminAuditLogPage.tsx:68`. **Đã sửa:** `listAllStaff()` lấy từng trang 100 dòng |
| ✅ | `/staff/home` (REVIEW) | Cả dashboard lỗi | Gọi `/staff/review/history` (chưa có) chung `Promise.all` với API khác (`StaffHomePage.tsx:41-46`). **Đã sửa:** `Promise.allSettled`, chỉ khối lịch sử báo lỗi. Backend vẫn cần endpoint này |
| ✅ | `/staff/auction/consignments` | Bấm nhận việc điều hướng tới `?consignment=undefined` | Backend trả `StaffTaskResponse`, frontend đọc `consignment_id`. **Đã sửa:** thiếu mã thì báo lỗi, không điều hướng (`pricingPathAfterClaim`). Chưa bấm thử được trên giao diện vì `GET /staff/auction/consignment-queue` còn 404 |
| ⚪ | `/mua-ngay`, `/mua-ngay/PRD-006` | Sản phẩm kênh đấu giá / sản phẩm test "SCRUM-520 Auction product 3" hiện trong danh sách Mua ngay | `GET /product/product_list` trả mọi sản phẩm ACTIVE, không lọc theo kênh bán |
| ⚪ | `/quy-che` | 5 mục "Đang hoàn thiện" | Nội dung chưa có |

## 2. Tình trạng luồng theo vai trò (backend thật)

| Vai trò | Chạy được | Không chạy / thiếu API |
|---|---|---|
| **Guest** | Trang chủ, danh mục, đấu giá, chi tiết phiên, mua ngay, tìm kiếm, giới thiệu, hướng dẫn | Trang người bán công khai `/nguoi-ban/:id` trống (`GET /sellers/{id}/profile` chưa có) |
| **Buyer** | Tổng quan, phiên đấu giá, hồ sơ, sổ địa chỉ, giỏ đồ, thanh toán giỏ, ví, phòng đấu giá | Lịch sử bid sập (mục 1). **Buy Now** (`POST /auctions/{id}/buy-now` 404). Nạp ví đang tắt (`topupEnabled=false`) nên không đăng ký cọc được nếu ví = 0. Đơn mua / trả hàng chỉ suy ra từ phiên thắng, không có API đơn hàng |
| **Seller** | Tổng quan, kho, thêm/sửa sản phẩm, chi tiết sản phẩm, phiên đấu giá, đơn bán, doanh thu (suy từ phiên), hồ sơ | Ký gửi (`/seller/consignments` 404 → cả cụm ký gửi, đăng lại, theo dõi nhập kho). Điểm uy tín, trang cửa hàng công khai (`/sellers/{id}/profile` 404) |
| **Staff** | REVIEW: hàng đợi → nhận → checklist → phê duyệt | REVIEW: lịch sử. AUCTION, OPERATIONS, FINANCE, SUPPORT: **toàn bộ** (xem STAFF_BACKEND_GAPS.md) |
| **Admin** | Bảng điều khiển kinh doanh, danh sách / tạo nhân viên, điều phối task, nhật ký hoạt động | Dashboard điều hành (lỗi size=200), tóm tắt nhân viên, khoá nhân viên, ma trận quyền, can thiệp ngoại lệ, webhook/IPN, tác vụ nền, biểu phí ký gửi, mẫu thông báo, theo dõi người thắng thanh toán |

## 3. API frontend cần nhưng backend chưa có (93 lời gọi)

**Ngoài Staff** (Staff xem STAFF_BACKEND_GAPS.md):

| Nhóm | Endpoint thiếu | Trang bị ảnh hưởng |
|---|---|---|
| Buyer | `POST /auctions/{id}/buy-now` | Nút Mua ngay trong phòng đấu giá (`RoomDialogs.tsx:295`) |
| Buyer | `PATCH /carts/items/{id}`, `DELETE /carts/vouchers`, `POST /carts/items/{id}/notify-restock`, `GET /watchlist` (405) | Hiện không trang nào gọi; hàm thừa trong service |
| Seller | 9 endpoint ký gửi: `GET|POST /seller/consignments`, `GET /consignments/{id}`, `…/proposals/{id}/accept|request-revision`, `…/withdraw`, `…/fee-payments`, `…/relist-requests`, `…/inbound/discrepancy-response` | Toàn bộ luồng ký gửi |
| Seller / Guest | `GET /sellers/{id}/profile` | Hồ sơ cửa hàng, điểm uy tín |
| Admin | `GET /admin/staff/summary`, `PUT /admin/staff/{id}/lock`, `GET /admin/staff-groups`, `PUT /admin/staff-groups/{g}/policy` | Quản lý nhân viên, phân quyền |
| Admin | `GET /admin/interventions/summary`, `GET /admin/interventions/auction-cancellations`, `POST …/{id}/approve|reject` | Can thiệp ngoại lệ (duyệt huỷ phiên) |
| Admin | `GET /admin/webhooks`, `/summary`, `POST …/{id}/replay` | Nhật ký webhook & IPN |
| Admin | `GET /admin/jobs`, `GET /admin/jobs/{id}/runs` | Giám sát tác vụ nền |
| Admin | `GET /admin/fee-schedules/consignment` + 5 endpoint draft/submit/withdraw | Biểu phí ký gửi |
| Admin | `GET|PUT /admin/notification-templates`, `POST …/{id}/test` | Mẫu email & thông báo |
| Admin | `GET /admin/winner-payments`, `GET /admin/winner-payments/{id}` | Theo dõi người thắng thanh toán |

**Backend có nhưng frontend không dùng:** `GET /auction/auction_price_range`, `/staff/auctions/**` (duyệt phiên cũ), `/staff/products/{id}/review|approve|reject`, `GET /staff/tasks/mine`, `GET /wallet/topups/{id}`, toàn bộ `/auto-bids/**`.

**Module backend có thư mục nhưng chưa có controller:** `order`, `refund`, `shipping`. Nghĩa là chưa có API đơn hàng, huỷ đơn, trả hàng/hoàn tiền, vận đơn cho người bán.

## 4. Đối chiếu business rules (quy tắc "Đã chốt")

### Đúng quy tắc

| Quy tắc | Kiểm tra |
|---|---|
| AUTH-01..06 | OTP 5 phút, gửi lại sau 60 giây, sai 5 lần phải lấy mã mới (`OtpService.java:27-33`) |
| INV-01 / MOD-01 / MOD-02 / MOD-03 | Sản phẩm mới chờ duyệt, buyer không thấy khi chưa duyệt, Staff duyệt/từ chối kèm lý do, audit (Newman đạt) |
| DEP-01 | Cọc = 10% giá khởi điểm, làm tròn lên 10.000 (`DepositAmounts.java`). Test thật: khởi điểm 1.020.000.000 → cọc 102.000.000 ✓ |
| BID-01 | Chỉ bid khi cọc LOCKED, kiểm tra ở server (`BidPlacementServiceImpl.java:116`) |
| BID-06 | Chỉ nhận bid khi phiên ACTIVE và trong khung giờ (`:219`) |
| DEP-02 / AUC-11 | Đóng phiên hoàn cọc người thua vào số dư khả dụng, có ghi giao dịch ví (`AuctionCloseService`) |
| PAY-04 / RES-08 | Callback VNPAY trùng không ghi nhận hai lần (`CheckoutService.java:222`) |
| DEP-05 | Cửa sổ thanh toán người thắng 24 giờ (`app.cart.payment-window-hours:24`) |

### Sai hoặc thiếu so với quy tắc đã chốt

| Mức | Quy tắc | Hiện trạng | Bằng chứng |
|---|---|---|---|
| 🔴 | **BID-02 / BID-04 / AUC-05 / AUC-06**: bước giá = 5% **giá khởi điểm**; < 10.000 làm tròn 1.000, ngược lại làm tròn 10.000, làm tròn **lên** | Backend lấy 5% **giá hiện tại**, làm tròn về **1 chữ số có nghĩa**, tối thiểu 10.000 | `BidIncrements.java`. Test thật: khởi điểm 1.020.000.000 → đúng phải là 51.000.000; backend trả **50.000.000** (5% × 1.054.000.000 làm tròn) |
| 🔴 | **BID-07 / AUC-07**: bid trong **10 phút** cuối → cộng **3 phút**, không giới hạn số lần | Cửa sổ **5 phút**, cộng **5 phút**, tối đa **7 lần**, và chỉ khi phiên bật cờ `extended_bidding` | `Auction.java:23-25, 118-125` |
| 🔴 | **AUC-02 / AUC-03**: Reserve **bắt buộc**; không đạt reserve → **UNSOLD**, hoàn cọc tất cả (AUC-09, DEP-03) | Reserve tuỳ chọn (cho phép null). Đóng phiên **không xét reserve**: bid cao nhất luôn thắng, không có trạng thái UNSOLD | `SellerAuctionServiceImpl.java:210-216`, `AuctionCloseService.close()` |
| 🔴 | **BID-08 / BID-09 / BID-10**: Buy Now chốt lot ngay; bid ≥ giá Buy Now phải chuyển sang xác nhận mua ngay; chỉ một người thành công | Không có endpoint Buy Now cho buyer; không chặn bid ≥ giá Buy Now (`spot_price` chỉ lưu, không dùng khi đặt giá) | `POST /auctions/{id}/buy-now` 404 |
| 🔴 | **DEP-06 / AUC-12 / REP-04**: người thắng không trả trong 24 giờ → mất cọc, cảnh báo, **−20 điểm** | Hết hạn chỉ bỏ chọn rồi xoá dòng giỏ; **cọc vẫn HELD mãi**, không tịch thu, không trừ điểm. Chỉ tịch thu khi buyer **tự xoá** lot khỏi giỏ | `CartRepository.expireItems()`, `CartService.forfeitDeposit()` |
| 🔴 | **DEP-07**: cọc tịch thu chia 70% Seller / 30% sàn | Tịch thu chỉ trừ khỏi ví buyer (`DEPOSIT_FORFEIT`), không ghi phần 70% cho seller | `CartRepository.java:190-195` |
| 🔴 | **REP-01..07**: điểm uy tín riêng Buyer/Seller, +2 / −10 / −20 / −30, lưu lịch sử | **Không có** bảng hay logic cập nhật điểm; chỉ đọc `reputation_score` ở màn duyệt | Không có code ghi điểm |
| 🔴 | **AUC-01 / BID-05-01**: chỉ Manual Bid, **loại bỏ Auto/Proxy Bid** | Backend vẫn có module `autobid` và mở `/auto-bids/**` (frontend không dùng) | `AutoBidController.java` |
| 🔴 | **FP-04 / FIX-02**: Seller xác nhận / từ chối đơn, lưu lý do | Chưa có API đơn hàng cho seller | Không có `OrderController` |
| 🔴 | **CAN-01..05**: buyer yêu cầu huỷ trước khi GHN nhận, seller duyệt, hoàn 100% nếu trả online | Chưa có API | Không có controller |
| 🔴 | **RET-01..10 / PAY-01 (bản v0.5)**: trả hàng 7 ngày, Staff duyệt, giữ tiền 7 ngày, chặn giải ngân khi đang tranh chấp | Chưa có API trả hàng, giải ngân | Không có `RefundController`, không có payout |
| 🔴 | **SHIP-02..04**: bàn giao 48 giờ, tối đa 72 giờ, quá hạn huỷ đơn và xử lý vi phạm | Chưa có job theo dõi hạn bàn giao | Không có code |
| 🔴 | **CON-01..07**: ký gửi Online/Premium, đề xuất giá, phí, thẩm định | Chưa có API | Không có controller ký gửi |
| 🟡 | **SELL-01**: seller phải được xác minh điều kiện bán trước khi tạo listing | Không thấy kiểm tra xác minh seller ngoài xác minh email | — |
| 🟡 | **BID-03**: UI gợi ý +5%, +10%, +15% | Backend gợi ý `next`, `next + 1 bước`, `next + 2 bước` | `BidPlacementServiceImpl.java:84` |
| ⚪ | Dữ liệu mẫu | `seed_active&upcoming_auctions.sql` tạo bid **không có cọc**, trái BID-01 (và làm sập trang lịch sử bid) | `GET /bids/me` trả `deposit.status=PENDING, required_amount=0` |

### Quy tắc còn "CẦN CHỐT" (không tính là lỗi, BA cần quyết)

FP-05 / FIX-03 (tự xác nhận đơn sau 30 phút), INV-06, INV-08, MOD-04, PAY-05 (hình thức hoàn tiền demo), RET-11 (phí ship trả hàng), AUC-05, AUC-07 (phí ký gửi), DEP-10 (mời người thứ hai khi winner bỏ), REP-08 (ngưỡng điểm), OD-01..OD-15.

## 5. Admin tạo tài khoản Staff (test ngày 16/11/2026)

**Kết luận: chạy được cho cả 5 nhóm.** `POST /user/create` chỉ Admin gọi được (quyền `USER.CREATE`, cấp cho ADMIN ở Flyway V13).

| Kiểm tra | Kết quả |
|---|---|
| Admin tạo 1 tài khoản cho mỗi nhóm SUPPORT, REVIEW, AUCTION, OPERATIONS, FINANCE | ✅ 201. Đăng nhập lại, `/auth/me` trả `roles: ["STAFF"]` và đúng nhóm đã chọn |
| Tạo một tài khoản thuộc nhiều nhóm (REVIEW + FINANCE) | ✅ 201 |
| Không chọn nhóm nào | ✅ bị chặn, 400 "Invalid staff group" |
| Staff gọi `POST /user/create` | ✅ bị chặn, 403 |
| Tài khoản mới hiện trong `GET /admin/staff` | ✅ |
| Tạo qua form `/admin/staff/new` | ✅ báo "Đã tạo tài khoản nhân viên … Nhóm: FINANCE", đăng nhập được ngay, không cần OTP |
| Đổi nhóm sau khi tạo (`PUT /admin/staff/{id}/groups`) | ✅ (bộ Newman) |

Còn thiếu quanh phần quản lý Staff:

| Mức | Thiếu gì | Ảnh hưởng |
|---|---|---|
| 🔴 | `PUT /admin/staff/{id}/lock` (404) | Không khoá / mở khoá được tài khoản Staff |
| 🟡 | `GET /admin/staff/summary` (404) | Ô thống kê ở `/admin/staff` không có số liệu |
| 🟡 | `GET /admin/staff-groups`, `PUT /admin/staff-groups/{g}/policy` (404) | Trang Phân quyền không có ma trận quyền. Test lại 19/11/2026: hết lỗi phân trang nhưng vẫn báo lỗi do thiếu endpoint này (việc của backend) |
| ✅ | Mô tả 5 nhóm trên form tạo Staff đang bằng tiếng Anh ("Customer support, read-only access."…) ở `frontend/src/utils/constants.ts` (`STAFF_GROUP_OPTIONS`) | **Đã Việt hoá 19/11/2026** |
| 🔴 | Tạo được tài khoản cho cả 5 nhóm, nhưng chỉ REVIEW có API để làm việc | Staff AUCTION, OPERATIONS, FINANCE, SUPPORT đăng nhập được nhưng các trang đều báo lỗi (xem STAFF_BACKEND_GAPS.md) |

## 6. Ưu tiên đề xuất

1. ✅ **Sửa ngay phía frontend** (mục 1): lịch sử bid sập, `size=200` ở admin, `Promise.all` ở dashboard REVIEW. Đã làm 19/11/2026.
2. **Backend sửa cho đúng quy tắc đấu giá đã chốt:** bước giá, anti-sniping, reserve/UNSOLD, Buy Now, tịch thu cọc khi quá 24 giờ + chia 70/30, bỏ auto-bid.
3. **Backend làm các module còn trống:** đơn hàng + huỷ + trả hàng + giải ngân (fixed-price), ký gửi, điểm uy tín, sau đó Staff (kho, tài chính, hỗ trợ) và Admin.
4. **Sửa seed** để bid luôn có cọc LOCKED.
