# Staff console: phần backend còn thiếu

Lần kiểm thử đầu: 15/11/2026 trên nhánh `UIProject`. **Cập nhật 20/11/2026 trên nhánh `BEProject`** sau khi làm SCRUM-552 đến SCRUM-558.

Cách chạy: database QA mới, `APP_SEED_STAFF_ENABLED=true`, nạp `seed data/seed_data_all_tables.sql`, chạy backend với `--app.task.lease.REVIEW=30s`, chạy bộ Newman `backend/src/test/postman/nexus-staff-matrix.json`, rồi đăng nhập 5 tài khoản `staff.*@nexus.test` và mở từng trang Staff trên Chrome với `VITE_USE_MOCK_API=false` (xem `docs/staff-testing.md`). Bộ Newman chỉ chạy đúng **một lần** cho mỗi database mới (các bước claim tiêu hết task mẫu).

Mức độ: 🔴 thiếu API, trang hoặc chức năng không chạy · 🟡 có API nhưng còn hạn chế / chờ BA chốt · ⚪ nhỏ · ✅ đã xong.

## Tóm tắt (20/11/2026)

- **Newman: 93/93 request, 134/134 kiểm tra** trên database QA mới.
- **Test backend: 596 test, 0 lỗi** (47 bỏ qua do cần cấu hình riêng như trước). Test mới: `StaffOperationsIntegrationTest` (7 ca) và `StaffPayoutConcurrencyTest` (2 thread giải ngân cùng khoản).
- **Đăng nhập thật** 4 tài khoản `staff.auction|operations|finance|support`: mọi API của nhóm trả 200, tài khoản nhóm khác (REVIEW) nhận 403.
- **Chrome với backend thật**: 19 trang của 4 nhóm AUCTION, OPERATIONS, FINANCE, SUPPORT mở được, không lỗi JavaScript, không API 4xx/5xx.
- Migration Staff: `V38__staff_operations.sql` (đổi số để không trùng `V35__order_line_identity.sql`; nội dung SQL giữ nguyên). Database từng chạy Staff ở V35 xem [hướng dẫn nâng cấp](migrations/staff-v35-collision.md). Migration gồm quyền mới, ký gửi, phiên nhiều lô, nhập/xuất kho, hàng hoàn, điều chỉnh tồn kho, khiếu nại, giải ngân, COD, hoàn tiền, sự cố thanh toán, thông báo Staff.

## Quyết định đã áp dụng (cần BA xem lại)

Theo chỉ đạo ngày 20/11/2026 (Sprint 5 mục 2, 3, 10, 11). Các tham số nằm trong `OpsSettings.java`, đổi bằng cấu hình `app.ops.*`, không hardcode.

| Chủ đề | Đã làm | Cấu hình |
|---|---|---|
| Duyệt kép (Sprint 5 mục 3: v0.7 bỏ) | **Điều chỉnh tồn kho có hiệu lực ngay** khi tạo, bắt buộc lý do + bằng chứng, audit `INVENTORY_ADJUSTED`. `POST …/adjustments/{id}/approve|reject` luôn 409. **Giải ngân một bước**: `propose` = `release`, cộng ví seller + ghi sổ `PAYOUT`, audit `PAYOUT_RELEASED`; `approve` luôn 409 | — |
| Sự kiện sinh task (SCRUM-553) | Seller gửi ký gửi / yêu cầu xem lại / đăng lại → `CONSIGNMENT_REQUEST` (AUCTION). Trả phí ký gửi Premium → `INBOUND_RECEIVE` (OPERATIONS). Đơn `PAID`/`PROCESSING` → kiện xuất kho + `OUTBOUND_DISPATCH` (OPERATIONS). Khoản giải ngân đủ điều kiện → `PAYOUT_APPROVAL` (FINANCE). Buyer gửi khiếu nại → `SUPPORT_REQUEST` (SUPPORT). Mỗi task có `sla_due_at` | `app.ops.sla.consignment|inbound|outbound|payout|support` (48h/24h/24h/48h/24h) |
| Sự kiện thông báo (SCRUM-558) | Được Admin giao task, bị Admin thu hồi task, task hết hạn giữ, task sắp hết hạn giữ | `app.ops.notification.lease-warning` (15m) |
| Phí ký gửi (BR-FEE-03 chưa chốt biểu phí) | Mặc định **0 đ** (chưa thu). Phí > 0 thì trừ ví Nexus, ghi sổ `CONSIGNMENT_FEE` (chưa có cổng VNPAY cho ký gửi) | `app.ops.consignment.fee.online|premium` |
| Hoa hồng giải ngân | 10% giá gõ búa (đấu giá), 6% (bán trực tiếp), làm tròn đến đồng | `app.ops.commission.auction|direct-sale` |
| Điều kiện giải ngân | Hết 7 ngày sau giao hàng, không có khiếu nại đang mở, COD đã đối soát | `app.ops.payout.hold-period` |
| Khiếu nại | Cửa sổ 7 ngày từ lúc giao; mỗi sản phẩm trong đơn một khiếu nại chưa bị từ chối; khiếu nại mở giữ khoản giải ngân của đơn | `app.ops.complaint.window` |
| Giám sát phiên | Chỉ đọc (BR-STA-05). Đã gỡ nút tạm dừng / tiếp tục / rút bid / đình chỉ bidder / huỷ phiên ở trang Giám sát | — |
| Phiên nhiều lô | Xuất bản phiên tạo một `auction.auction` `SCHEDULED` cho mỗi lô: giá khởi điểm + Reserve (bắt buộc, ≥ giá khởi điểm) từ đề xuất seller đã đồng ý, bước giá theo % (≥ 5%), cọc theo `DepositAmounts` (10%). Cửa sổ chống chốt giá phút chót dùng cấu hình chung `app.auction.anti-sniping.*`; bậc bước giá, phí người mua, phòng riêng của bản nháp chỉ lưu để hiển thị | — |

## Đã xong (20/11/2026)

| Ticket | Nội dung |
|---|---|
| SCRUM-552 | `consignment_id` trong response claim / claim-next (`CSG-042`, null với loại khác) |
| SCRUM-553 | Sinh task cho AUCTION, OPERATIONS, FINANCE, SUPPORT từ nghiệp vụ thật (bảng trên). Quyền mới: `COMPLAINT.VIEW`, `COMPLAINT.HANDLE` (SUPPORT), `REFUND.VIEW`, `REFUND.CREATE`, `PAYMENT.RECONCILE` (FINANCE), `INVENTORY.ADJUST` (OPERATIONS), ADMIN có tất cả |
| SCRUM-554 | `GET /staff/auction/consignment-queue`, `GET …/consignments/{id}/appraisal`, `POST …/proposal|inspection|reject`, `GET /staff/auction/sessions/setup`, `PUT …/sessions/draft`, `POST /staff/auction/sessions`, `GET /staff/auction/sessions`, `GET /staff/auctions/{id}/monitor` (chỉ đọc) |
| SCRUM-555 | `GET /staff/warehouse/dashboard`, nhập kho (`inbound-orders`, `…/receive` multipart 4 ảnh, `…/issue`), xuất kho (`outbound-orders`, `…/handover`), hàng hoàn (`returns`, `…/arrive|verify-tag|accept|flag`), `vault-items`, `adjustments` |
| SCRUM-556 | `GET /staff/finance/dashboard`, `GET /staff/payouts[/{id}]`, `POST …/propose|release|hold`, `GET /staff/cod/orders`, `POST /staff/cod/reconcile` (Payment → SUCCESS khi đối soát, Sprint 5 mục 7), `GET /staff/refunds/claims`, `POST /staff/refunds` (hoàn vào ví, một lần mỗi khiếu nại), `GET /staff/reports/revenue` (từ khoản đã giải ngân + phí ký gửi đã thu), `GET /staff/payment-incidents`, `POST …/{id}/verify` |
| SCRUM-557 | `GET /staff/support/dashboard`, `GET /staff/complaints[/{id}]`, `POST …/accept|reject`, `POST …/return-shipment/refresh`. Frontend nhận diện nhóm SUPPORT bằng `COMPLAINT.VIEW` |
| SCRUM-558 | `GET /staff/notifications`, `GET …/unread-count`, `POST …/{id}/read`, `POST …/read-all`; chuông header có số chưa đọc, danh sách, đánh dấu đã đọc |
| Phía tạo dữ liệu (ngoài ticket, theo lựa chọn 1-B) | Seller: `POST|GET /seller/consignments`, `GET /consignments/{id}`, `POST …/proposals/{pid}/accept|request-revision`, `…/withdraw`, `…/fee-payments`, `POST /seller/consignments/{id}/relist-requests`, `…/inbound/discrepancy-response`. Buyer: `POST|GET /buyer/complaints` (multipart, nhận `auction_id` vì "Đơn mua" dựng từ phiên đã thắng); form trả hàng của buyer đã gửi thật |

Cách làm chung: mọi API mới có `@PreAuthorize` theo quyền nhóm; thao tác của Staff ghi audit cùng transaction; quyết định trên task gọi `requireLease` trước (task OPEN của kiện xuất kho / khoản giải ngân được người ký nhận rồi đóng); tiền và trạng thái cập nhật có điều kiện + khoá dòng nên gọi lặp không cộng trừ hai lần. Job `StaffWorkGenerator` (mỗi 60 giây, `app.ops.generator.*`) quét dữ liệu và ghi một lần nhờ ràng buộc UNIQUE, không sửa `StaffTaskService` hay luồng thanh toán.

## Còn lại / hạn chế

| Mức | Nội dung | Ghi chú |
|---|---|---|
| 🟡 | Phí ký gửi theo tier (BR-FEE-03), làm tròn cọc (BR-DEP-02), tỷ lệ chia tiền tịch thu cọc | Đang dùng cấu hình mặc định ở bảng trên. BA chốt thì đổi cấu hình, không phải sửa code |
| 🟡 | Hậu quả của kết luận sự cố cổng thanh toán (`GATEWAY_ERROR` có gia hạn thanh toán / huỷ tịch thu cọc không) | Hiện chỉ ghi nhận kết luận + audit, chưa tự gia hạn hay hoàn cọc |
| 🟡 | Khiếu nại `DISPUTE` của seller về biên bản sai lệch nhập kho | Ghi nhận phản hồi; hồ sơ vẫn `DISCREPANCY`, chưa có luồng SUPPORT xử lý tiếp |
| 🟡 | Vận đơn GHN cho chiều hoàn hàng | Tạo mã vận đơn nội bộ; `return-shipment/refresh` trả trạng thái nội bộ, chưa gọi API GHN |
| 🟡 | Ảnh/video bằng chứng lưu chung `app.storage.image-dir`, tên file ngẫu nhiên `ops-<uuid>` | Không đoán được đường dẫn nhưng vẫn là file tĩnh công khai; production cần kho riêng có kiểm tra quyền. Giới hạn kích thước theo `spring.servlet.multipart` (video lớn có thể bị từ chối) |
| ⚪ | Cảm biến kho, RFID, VIP tier, độ trễ engine | Không có nguồn dữ liệu thật: trả giá trị trung tính và liệt kê trong `unavailable_fields` |
| ⚪ | Trang "Duyệt kép giải ngân" vẫn còn trên menu FINANCE | Trang đã ghi "Không áp dụng" khi backend trả ngưỡng `null`; có thể gỡ mục menu |
| ⚪ | Hồ sơ do seeder Staff tạo không gắn người bán | Cột "Người bán" ở hàng đợi REVIEW trống với dữ liệu seeder |

## Các mục đã có trên `main` trước đợt này (theo code, cần retest khi có dịp)

- `GET /staff/review/history` (Lịch sử duyệt REVIEW).
- `GET /staff/auctions/dashboard` tách controller riêng, không còn bị `/staff/auctions/{id}` bắt (trang chủ AUCTION mở được ngày 20/11).
- Admin: `GET /admin/staff/summary`, `PUT /admin/staff/{id}/lock`, `GET /admin/staff-groups`. Còn thiếu `PUT /admin/staff-groups/{g}/policy` (ma trận quyền ở `/admin/permissions`).
- Tạo Staff (`POST /user/create`) và đổi nhóm (`PUT /admin/staff/{id}/groups`) chạy được cho cả 5 nhóm (test 16/11/2026).

## Frontend đã làm

- ✅ (19/11) Tách `Promise.all` ở trang chủ REVIEW; kiểm tra nhóm cho route `/staff/*`; chặn điều hướng khi thiếu `consignment_id`.
- ✅ (20/11) Trang chủ Staff chọn dashboard theo nhóm (`?nhom=…`) cho nhân viên nhiều nhóm. Quyết định BA/PO: giữ nguyên migration V23.
- ✅ (20/11) Chuông thông báo Staff; form trả hàng buyer gửi thật; gỡ thao tác can thiệp ở trang Giám sát phiên; điều chỉnh tồn kho và trang duyệt giải ngân hiển thị đúng chế độ một bước; nhãn trạng thái ký gửi `REJECTED` cho seller.
