# Staff console: phần backend còn thiếu

Kết quả kiểm thử luồng Staff ngày 15/11/2026 trên nhánh `UIProject`, với backend thật (không mock).

Cách chạy: database QA mới, `APP_SEED_STAFF_ENABLED=true`, nạp `seed data/seed_data_all_tables.sql`, chạy bộ Newman `backend/src/test/postman/nexus-staff-matrix.json`, rồi đăng nhập 5 tài khoản `staff.*@nexus.test` và mở từng trang Staff trên Chrome với `VITE_USE_MOCK_API=false` (xem `docs/staff-testing.md`).

Mức độ: 🔴 thiếu API, trang hoặc chức năng không chạy · 🟡 có API nhưng sai đường dẫn, sai kiểu dữ liệu hoặc phải làm vòng · ⚪ nhỏ, hiển thị hoặc dữ liệu mẫu.

## Tóm tắt

- **Newman: đạt 93/93 request, 134/134 kiểm tra.** Bộ test chỉ phủ đăng nhập, phân quyền theo nhóm, nhận task, hạn giữ task, duyệt sản phẩm và audit log. Nó không phủ nghiệp vụ của Kho, Đấu giá, Tài chính và Hỗ trợ.
- **REVIEW** chạy được luồng chính: nhận task → tích checklist → phê duyệt (`POST /staff/tasks/{id}/claim`, `POST /staff/review/requests/{id}/approve` đều trả 200). Trang chủ và trang Lịch sử duyệt vẫn lỗi.
- **AUCTION, OPERATIONS, FINANCE, SUPPORT**: mọi trang báo lỗi khi tắt mock. 21/27 trang Staff gọi khoảng 60 endpoint mà backend chưa có.
- Ở chế độ mock (`VITE_USE_MOCK_API=true`, cấu hình mặc định) cả 27 trang đều hiển thị được, nên không thấy các lỗi này.

## API backend đang có cho Staff

- `StaffTaskController`: `GET /staff/tasks`, `GET /staff/tasks/mine`, `GET /staff/tasks/summary`, `GET /staff/queues/REVIEW/tasks`, `POST /staff/tasks/claim-next`, `POST /staff/tasks/{id}/claim|release`
- `StaffReviewController`: `GET /staff/review/requests/{id}`, `POST /staff/review/requests/{id}/approve|reject`
- `StaffProductReviewController`: `/staff/products/{id}/review|approve|reject` (frontend không dùng)
- `StaffAuctionController`: danh sách, tổng hợp, chi tiết, duyệt, từ chối phiên của seller tại `/staff/auctions/**` (màn cũ, frontend không dùng)
- Admin: `PUT /admin/staff/{id}/groups`, `POST /admin/tasks/{id}/reassign|revoke`, `GET /admin/audit-logs`, dashboard

Chưa có controller nào cho kho, tài chính, khiếu nại, điều chỉnh tồn kho, phiên đấu giá (khởi tạo / giám sát).

## REVIEW (Thẩm định & kiểm duyệt)

| Mức | Thiếu gì | Ảnh hưởng |
|---|---|---|
| 🔴 | `GET /staff/review/history` trả 404. Backend có DTO `ReviewHistoryListResponse`, `ReviewHistoryItemResponse` nhưng chưa có service / endpoint | Trang **Lịch sử duyệt** (`/staff/review/history`) lỗi. Trước đây trang chủ REVIEW lỗi toàn bộ; **frontend đã đổi sang `Promise.allSettled` (19/11/2026)** nên nay chỉ khối lịch sử báo lỗi. Backend vẫn cần endpoint này |
| ⚪ | Hồ sơ do seeder Staff tạo không gắn người bán (bảng `catalog.product` không có cột người bán) | Cột "Người bán" ở hàng đợi và khung "Người bán" ở trang chi tiết trống / "Không rõ". Cần kiểm tra lại với sản phẩm do seller thật gửi |
| 🟡 | Khi quyền giữ task hết hạn, task không thấy trở về OPEN ngay | Trang chi tiết báo "đã trả về hàng đợi chung", nhưng hàng đợi vẫn ghi "Bạn đang giữ… 00:00:00" và không cho nhận task khác. Mới thấy với hạn 30 giây của môi trường test |

## AUCTION (Đấu giá)

| Mức | Thiếu gì | Ảnh hưởng |
|---|---|---|
| 🔴 | `GET /staff/auctions/dashboard` bị `GET /staff/auctions/{auctionId}` (`StaffAuctionController.java:60`) bắt mất, trả **400 "Invalid auctionId format"**. `SecurityConfig.java:121-123` cũng gán cả `/staff/auctions/**` cho quyền `AUCTION.REVIEW` | Trang chủ AUCTION lỗi. Các API đề xuất `/staff/auctions/{id}/monitor|suspend|resume|cancel|pause` cũng sẽ đụng namespace này. Cần đổi prefix hoặc tách controller |
| 🔴 | `GET /staff/auction/consignment-queue` (404) | Hàng đợi ký gửi (`/staff/auction/consignments`) lỗi |
| ✅ | `POST /staff/tasks/claim-next` và `/{id}/claim` chưa trả `consignment_id` | **Đã sửa (20/11/2026, SCRUM-552):** `StaffTaskResponse` có `consignment_id` dạng `CSG-042` khi task có `ref_type = CONSIGNMENT`, `null` với loại khác; `ref_id`, `assignee_id` giữ nguyên kiểu. Hiện chưa luồng nào sinh task ký gửi nên giá trị thật xuất hiện sau SCRUM-553/554 |
| 🔴 | Thẩm định / đề xuất giá: `GET /staff/auction/consignments/{id}/appraisal`, `POST …/proposal`, `/inspection`, `/reject` | Trang Xét duyệt & đề xuất giá không chạy |
| 🔴 | Khởi tạo phiên: `GET /staff/auction/sessions/setup` (404), `PUT /staff/auction/sessions/draft`, `POST /staff/auction/sessions` | Trang Lên lịch phiên báo "Không tải được dữ liệu khởi tạo phiên" |
| 🔴 | `GET /staff/auction/sessions` | Danh sách phiên không chạy |
| 🔴 | Giám sát phiên: `GET /staff/auctions/{id}/monitor`, `POST …/suspend`, `/resume`, `/cancel {reason_code, otp}`, `/bids/{bidId}/retract`, `/bidders/{alias}/suspend`, `/pause`, `/bidder-verification` | Trang Giám sát phiên không chạy |
| ✅ | Thẻ "ISO/IEC 27001 / Hệ thống ký quỹ: đảm bảo 100%" viết cứng (`StaffSessionListPage.tsx:312-321`) | **Đã bỏ (19/11/2026)** |

## OPERATIONS (Kho)

| Mức | Thiếu gì | Ảnh hưởng |
|---|---|---|
| 🔴 | `GET /staff/warehouse/dashboard` (404) | Trang chủ kho lỗi |
| 🔴 | `GET /staff/warehouse/inbound-orders` (404), `GET|POST …/inbound-orders/{id}/receive` (multipart), `POST …/{id}/issue` | Đơn gửi kho, Nhận hàng không chạy |
| 🔴 | `GET /staff/warehouse/outbound-orders`, `POST …/outbound-orders/handover` | Xuất kho / bàn giao GHN không chạy |
| 🔴 | `GET /staff/warehouse/returns`, `POST …/{id}/arrive|verify-tag|accept|flag` | Hàng hoàn không chạy |
| 🔴 | `GET /staff/warehouse/vault-items`, `GET|POST /staff/warehouse/adjustments`, `POST …/{id}/approve|reject`; chưa có quyền điều chỉnh tồn kho | Điều chỉnh tồn kho không chạy |

## FINANCE (Tài chính)

| Mức | Thiếu gì | Ảnh hưởng |
|---|---|---|
| 🔴 | `GET /staff/finance/dashboard` (404) | Trang chủ tài chính lỗi |
| 🔴 | `GET /staff/payouts` (404), `GET /staff/payouts/{id}`, `POST …/propose|approve|release|hold` | Giải ngân, chi tiết giải ngân, phê duyệt không chạy. Trang Phê duyệt còn gọi chi tiết từng khoản một; nên có API trả sẵn danh sách chờ duyệt kèm chi tiết |
| 🔴 | `GET /staff/cod/orders`, `POST /staff/cod/reconcile` | Đối soát COD không chạy |
| 🔴 | `GET /staff/refunds/claims`, `POST /staff/refunds`; chưa có quyền `REFUND.*` | Hoàn tiền không chạy |
| 🔴 | `GET /staff/reports/revenue` | Báo cáo doanh thu không chạy |
| 🔴 | `GET /staff/payment-incidents`, `POST …/{id}/verify` | Sự cố thanh toán không chạy |

## SUPPORT (Chăm sóc khách hàng)

| Mức | Thiếu gì | Ảnh hưởng |
|---|---|---|
| 🔴 | `GET /staff/support/dashboard` (404) | Trang chủ hỗ trợ lỗi |
| 🔴 | `GET /staff/complaints` (404), `GET /staff/complaints/{id}`, `POST …/accept {note}`, `/reject {reason}`, `/return-shipment/refresh` | Khiếu nại và chi tiết khiếu nại không chạy |
| 🟡 | Chưa có quyền `COMPLAINT.*` | Frontend nhận diện nhóm SUPPORT tạm bằng `REPUTATION.PENALTY.VIEW` (`utils/permissions.ts`) |

## Chung cho cả console Staff

| Mức | Thiếu gì | Ảnh hưởng |
|---|---|---|
| 🔴 | Backend chỉ tạo task cho `PRODUCT_REVIEW` và `PRODUCT_REVISION_REVIEW` (`StaffTaskService.open`). Các loại task khác trong `TaskTypes.java:22-28` chỉ là mẫu, không có nơi nào sinh ra | Hàng đợi của AUCTION, OPERATIONS, FINANCE, SUPPORT luôn rỗng |
| ✅ | Route `/staff/*` chỉ kiểm tra vai trò STAFF (`router.tsx:216-255`), không kiểm tra nhóm | **Đã sửa (19/11/2026):** `StaffGroupGuard` bọc 23 route theo nhóm, dùng chung hàm quyền với menu. Mở trang nhóm khác bằng URL sẽ thấy "Trang này dành cho nhóm khác". Backend vẫn là nơi chặn quyền thật |
| ✅ | Migration V23 (dòng 129-136) đưa mọi nhân viên cũ vào cả REVIEW và AUCTION; nhân viên nhiều nhóm chỉ thấy dashboard REVIEW | **Quyết định BA/PO (20/11/2026): giữ nguyên V23**, không thêm migration chỉnh nhóm; Admin đổi nhóm qua `PUT /admin/staff/{id}/groups` nếu cần. **Frontend đã sửa (20/11/2026):** `/staff/home` có thanh chọn dashboard theo nhóm (`?nhom=tai-chinh`…) khi nhân viên thuộc nhiều nhóm |
| 🔴 | API thông báo cho Staff | Chuông ở header chỉ là biểu tượng, không bấm được |

## Việc frontend có thể làm ngay (không cần backend)

- ✅ (19/11/2026) Tách `Promise.all` ở trang chủ REVIEW để thiếu API lịch sử không làm hỏng cả trang.
- ✅ (19/11/2026) Thêm kiểm tra nhóm cho route `/staff/*`.
- ✅ (19/11/2026) Chặn điều hướng khi thiếu `consignment_id`.
- ✅ (20/11/2026) Nhân viên nhiều nhóm chọn được dashboard theo nhóm ở `/staff/home`.

## Admin: quản lý nhóm Staff

| Mức | Thiếu gì | Ảnh hưởng |
|---|---|---|
| 🟡 | `GET /admin/staff-groups`, `PUT /admin/staff-groups/{g}/policy` (404) | Trang Phân quyền (`/admin/permissions`) không có ma trận quyền theo nhóm. Đã hết lỗi phân trang (19/11/2026) nhưng vẫn báo lỗi do thiếu endpoint |
| 🔴 | `PUT /admin/staff/{id}/lock` (404) | Không khoá / mở khoá được tài khoản Staff |
| 🟡 | `GET /admin/staff/summary` (404) | Ô thống kê ở `/admin/staff` không có số liệu |
| ✅ | Tạo Staff (`POST /user/create`) và đổi nhóm (`PUT /admin/staff/{id}/groups`) | Chạy được cho cả 5 nhóm (test 16/11/2026). Mô tả nhóm trên form đã Việt hoá (19/11/2026) |
