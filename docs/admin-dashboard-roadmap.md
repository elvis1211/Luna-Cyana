# Admin Dashboard: lộ trình thay số giả bằng số thật

Tài liệu này ghi lại phần đã làm (đợt 1) và các việc còn lại (đợt 2 đến 4) để làm tiếp sau này.
Mã `GAP-*`, `FR-*` tham chiếu tới [business-rules.md](./business-rules.md).

## Hiện trạng

| Đợt | Nội dung | Trạng thái |
| --- | --- | --- |
| 1 | Dashboard đọc dữ liệu sẵn có | Đã xong |
| 2 | Gỡ chặn thanh toán để có đơn hàng thật | Chưa làm |
| 3 | Đồng bộ trạng thái vận chuyển, phí cổng thanh toán | Chưa làm |
| 4 | Vòng đời đơn, quyết toán, sổ cái, hoàn tiền | Chưa làm |

**Thứ tự:** đợt 2 cần làm trước vì đơn trên 5.000.000 VND vẫn chưa thanh toán được (`GAP-SHIP-01`), nên GMV và các số về đơn hàng chỉ phản ánh các đơn nhỏ.

### Quyết định nhóm cần chốt trước đợt 4

- Tỉ lệ phí sàn (`FR-ORD-07`). Số 8% trong mock chỉ là giả định.
- Cách chia tiền cọc bị tịch thu (`FR-CLOSE-05`).

## Quy ước của dashboard

Giữ các quy ước này khi làm tiếp:

- **`null` khác `0`.** `null` là Nexus chưa ghi nhận số đó, giao diện hiện "Not tracked yet". `0` là đã đo và bằng không. Không điền số ước lượng thay cho `null`.
- **Đơn đã trả tiền** tính theo `commerce.payment.status = 'SUCCESS'`, không theo `order_status`, để số không đổi khi đơn đi tiếp sang các trạng thái sau `PAID`.
- **Thời gian** theo giờ Việt Nam. Kỳ hiện tại gồm cả hôm nay, kỳ so sánh là số ngày tương đương ngay trước đó.
- **Chế độ mock:** `VITE_USE_MOCK_API=true` hiện đủ mọi số kèm nhãn "Demo data", để xem trước giao diện. Khi một khu vực có số thật, không cần sửa mock.

**Cách nối một khu vực mới:**

1. Thêm truy vấn vào `AdminDashboardRepository`.
2. Thay `null` tương ứng trong `AdminDashboardService.build`, và đổi kiểu `Object` trong `AdminDashboardResponse` thành record cụ thể.
3. Thêm test vào `AdminDashboardQueryTest`.

Frontend đã có sẵn giao diện cho các khu vực này: khi API trả dữ liệu thay vì `null`, khu vực sẽ tự hiển thị.

## Đợt 1: đã làm

`GET /api/v1/admin/dashboard?period=7D|30D|90D|YTD` (mặc định `30D`), chỉ role `ADMIN`.

- Backend: package `com.nexus.backend.dashboard`.
- Frontend: `services/api/adminDashboardApi.ts`, `pages/admin/AdminDashboardPage.tsx`, `components/admin/`.

| Số liệu | Cách tính |
| --- | --- |
| Gross merchandise value | Tổng `orders.subtotal_amount` của đơn có payment `SUCCESS`, theo `paid_at` |
| Shipping revenue | Tổng `orders.shipping_fee`, cùng điều kiện |
| Payment operations | Theo `payment_method` `ACTIVE`. Volume chỉ tính `SUCCESS`. Success = `SUCCESS / (SUCCESS + FAILED)`, bỏ qua `PENDING` |
| Live auctions | Số phiên `ACTIVE` lúc này, không theo kỳ |
| Auctions closed | Số phiên `ENDED` có `closed_at` trong kỳ |
| Sell-through | Trong các phiên trên, tỉ lệ đã có đơn thanh toán thành công |
| Avg. bids per lot | Số bid `VALID` của các phiên trên chia cho số phiên |
| Active bidders | Số người có bid `VALID` trong kỳ |
| New bidders | Số người có bid `VALID` **đầu tiên** rơi vào kỳ |
| New sellers | Số chủ `inventory` có phiên **đầu tiên** được tạo trong kỳ |
| Shipment status, danh sách vận đơn | `logistics.shipment` của đơn đã trả tiền, tạo trong kỳ. Danh sách lấy 20 vận đơn mới nhất |

**Hạn chế đã biết:**

- **Sell-through của phiên mới chốt thường thấp hơn thực tế,** vì người thắng chưa kịp thanh toán.
- **Trạng thái vận đơn hầu như chỉ ở nhóm Pending,** vì code hiện chỉ ghi `PENDING` và `CREATED`. Hết hạn chế này sau đợt 3.
- **`days_late` luôn bằng 0,** vì chưa có code ghi `estimated_delivery_date`. Hết hạn chế này sau đợt 3.
- **Bộ lọc trạng thái vận đơn chỉ lọc trong 20 dòng đã tải,** trong khi các số đếm tính trên toàn kỳ.
- **GMV chưa trừ đơn huỷ hoặc hoàn tiền,** vì hai luồng này chưa tồn tại. Cần xử lý ở đợt 4.

## Đợt 2: gỡ chặn thanh toán

Không đụng tới dashboard, nhưng là điều kiện để dashboard có số.

- [ ] `GAP-SHIP-01`: thêm giao hàng thủ công cho lô vượt giới hạn 5.000.000 VND của GHN (`FR-SHIP-01`). Ghi `carrier_name` riêng, ví dụ `MANUAL`.
- [ ] `GAP-SHIP-02`: thêm cân nặng và kích thước vào form và API tạo sản phẩm.
- [ ] Thêm cột `created_at` cho `identity.users` và `commerce.wallet_transaction`, kiểu nullable. Để `NULL` cho dòng cũ, vì nếu dùng `DEFAULT now()` cho cả dòng cũ thì chúng sẽ bị tính là phát sinh vào ngày chạy migration. Nên làm sớm vì dữ liệu chỉ bắt đầu tích lũy từ lúc có cột.

## Đợt 3: vận chuyển và phí cổng thanh toán

**Mở được:** Carrier performance, trạng thái vận đơn đầy đủ, `days_late`, Payment processing fees.

- [ ] Scheduler gọi GHN định kỳ để cập nhật `shipment.status`, `shipped_at`, `delivered_at`, `failed_reason`. Làm theo job thử lại sẵn có trong `GhnService`. Cách này không cần URL công khai như webhook.
- [ ] Ghi `estimated_delivery_date` khi tạo vận đơn, nếu GHN có trả ngày dự kiến (cần kiểm tra lại response của GHN).
- [ ] Webhook GHN có xác thực chữ ký và idempotent, thêm sau khi đã deploy (`GAP-SHIP-04`, `FR-SHIP-04`).
- [ ] Trả `carriers` trong dashboard: số vận đơn, tỉ lệ đúng hẹn, số ngày giao trung bình, số thất bại.
- [ ] Cấu hình tỉ lệ phí VNPay, lưu số phí vào payment lúc thanh toán thành công, và ghi rõ là ước tính cho đến khi đối soát được với VNPay. Phí nạp ví cũng là phí VNPay, cần tính riêng.

**Vẫn để `null`:** `shipping_economics` và `shipping_margin`. `shipment.shipping_fee` lấy từ báo giá GHN và chưa có cột chi phí thực, nên chỉ mở khi đối soát được chi phí với GHN.

## Đợt 4: quyết toán và sổ cái

**Mở được:** Net revenue, Take rate, Return rate, Cash flow, Escrow, Settlements.

**Vòng đời đơn**

- [ ] Controller đơn hàng và chuyển trạng thái `PAID` → `PROCESSING` → `SHIPPING` → `COMPLETED`, có ghi lịch sử (`GAP-ORD-01`, `FR-ORD-01`).
- [ ] Người mua xác nhận đã nhận, tự xác nhận sau 7 ngày (`FR-ORD-04`, `FR-ORD-06`).
- [ ] Khiếu nại tạm dừng giải ngân (`FR-ORD-08`).

**Quyết toán**

- [ ] Bảng `seller_settlement`: người bán, tiền gộp, tỉ lệ phí, phí sàn, tiền thực nhận, trạng thái, `scheduled_at`, `paid_at` (`GAP-ORD-02`, `FR-ORD-05`).
- [ ] Lưu tỉ lệ phí theo từng dòng, để đổi tỉ lệ sau này không làm sai số cũ.
- [ ] Tính theo từng lô, không theo đơn: một đơn có thể gồm nhiều lô của nhiều người bán. Xác định người bán qua `order_product.inventory_id`.
- [ ] Ví người bán và giao dịch `SELLER_PAYOUT` (`GAP-PAY-04`, `FR-PAY-03`).

**Sổ cái `commerce.ledger_entry`**

- [ ] Mỗi dòng gồm `type`, `order_id`, `amount`, `occurred_at`, chỉ thêm không sửa. Các loại: `ORDER_PAYMENT`, `COMMISSION`, `SELLER_PAYOUT`, `GATEWAY_FEE`, `SHIPPING_COST`, `REFUND`, `DEPOSIT_FORFEIT`.
- [ ] Net revenue, Take rate và Cash flow đều tính bằng `SUM` trên bảng này, để các khu vực luôn khớp nhau.
- [ ] Tách tiền cọc bị tịch thu thành dòng riêng, không gộp vào commission.

**Hoàn tiền**

- [ ] Luồng hoàn tiền (`FR-PAY-01`). Có bảng `commerce.refund` nhưng chưa có code nào ghi vào. Return rate lấy từ đây, và GMV cần trừ các đơn này.

**Cách tính Escrow khi đã có vòng đời đơn**

| Nhóm | Điều kiện |
| --- | --- |
| Awaiting delivery | Đã trả tiền, chưa `DELIVERED` |
| 7-day confirmation window | Đã `DELIVERED`, chưa đủ 7 ngày, chưa xác nhận |
| Ready to release | Đơn `COMPLETED`, chưa giải ngân |
| Disputed | Đang có khiếu nại |

## Khi tải tăng

Các truy vấn hiện tính trực tiếp trên dữ liệu gốc mỗi lần mở trang. Khi dashboard chậm, thêm index cho `payment(paid_at)`, `auction(closed_at)`, `bid(bid_time)` trước, sau đó mới cân nhắc bảng tổng hợp theo ngày.
