# Buyer UI: phần backend còn thiếu

Ghi lại trong lúc làm lại giao diện Buyer theo thiết kế `docs/stitch/*_buyer.html`.
Frontend chỉ nối những API đang có. Các mục dưới đây **chưa sửa backend**, chờ quyết định.

Ký hiệu: 🔴 chặn chức năng · 🟡 thiếu dữ liệu hiển thị, UI đã ẩn hoặc thay thế · ⚪ chỉ là trang trí trong thiết kế, đề xuất bỏ

---

## Dùng chung (header, sidebar của mọi trang Buyer)

| Mức | Thiếu gì | Thiết kế dùng ở đâu | UI hiện tại |
|---|---|---|---|
| 🟡 | API thông báo (danh sách, số chưa đọc, đánh dấu đã đọc) | Chuông thông báo trên header ("bị vượt giá", "đã thắng", "nạp tiền thành công") | Bỏ chuông |
| 🔴 | API danh sách đơn mua `GET /orders` | Sidebar "Đơn mua", trang Quản lí đơn | Đã mở trang Đơn mua, dựng tạm từ phiên đã thắng (xem mục Đơn mua bên dưới) |
| 🔴 | API trả hàng (tạo yêu cầu, danh sách, chi tiết) | Sidebar "Yêu cầu trả hàng", trang Tạo đơn trả hàng, Chi tiết trả hàng | Mục vẫn gắn nhãn **SẮP CÓ**, trang giới thiệu quy trình |
| 🟡 | `won_awaiting_payment` của `/bids/me/summary` đếm cả phiên đã **quá hạn 24h** (cọc vẫn `HELD` cho tới khi bị xử lý) | Badge "Đơn mua", banner Tổng quan | Badge có thể lệch với tab "Chờ thanh toán" (trang Đơn mua tự tính theo hạn 24h) |
| 🟡 | `keyword` của `/bids/me` chỉ tìm theo **tên sản phẩm**, không tìm theo mã phiên | Ô tìm kiếm Lịch sử, Đơn mua | Đã đổi gợi ý ô tìm kiếm thành "Tìm theo tên sản phẩm" |
| ⚪ | "Thành viên VIP", "Hạn mức đấu giá" | Header, sidebar | Không hiển thị |

Đã có và đã nối: số dư ví (`GET /wallet`), điểm uy tín (`rating` trong `GET /profile/me`), số phiên đang tham gia (`GET /bids/me/summary`).

## Tổng quan (`/buyer/home`, `Tổng_quan_buyer.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | Phiên thắng nào **đã/chưa thanh toán** và **hạn thanh toán** của từng phiên. `GET /bids/me` chỉ có `status=WON`, còn `/bids/me/summary` chỉ có tổng `won_awaiting_payment` | Banner chỉ trỏ thẳng tới 1 phiên khi chắc chắn (1 phiên thắng, 1 phiên chờ trả); nhiều phiên thì dẫn về Lịch sử. Không có đồng hồ đếm ngược hạn trả |
| 🟡 | "Đăng nhập gần nhất lúc … từ …" | Bỏ |
| 🟡 | Số phiên đang bị khoá cọc (thiết kế: "trong 3 phiên"). `/wallet` chỉ có tổng `heldBalance` | Chỉ hiện tổng tiền cọc đang khoá |
| ⚪ | Nút "Bộ lọc lô", "Xuất biên bản", "Hóa đơn điện tử", "Bảo chứng vật lý" | Bỏ. Bảng chỉ có "Thanh toán / Xem" và "Xem lại" |

## Lịch sử đặt giá (`/buyer/history`, `Lịch_sử_buyer.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | Sắp xếp cho `GET /bids/me` (mới nhất, cũ nhất, giá đặt cao nhất). Hiện chỉ có `status`, `keyword`, `page`, `size` | Bỏ ô "Sắp xếp" |
| 🟡 | Phiên thắng **đã/chưa thanh toán** và **hạn thanh toán** trên từng dòng (giống mục ở Tổng quan) | Phiên thắng luôn có nút "Thanh toán / Xem", trang `/pay` tự hiện đúng trạng thái. Không có đồng hồ hạn trả |
| 🟡 | Số lượt bid của phiên, tên phiên/đợt đấu giá, giá cao nhất **do ai** đặt (paddle) | Bỏ. Dòng phụ hiện bước giá và giá khởi điểm |
| 🟡 | Lý do huỷ phiên | Chỉ hiện "Phiên đã huỷ" |
| ⚪ | Lọc "Kỳ giao dịch: năm", "Xem biên bản huỷ", "Smart Escrow Vault", hotline VIP | Bỏ |

Đã có và đã nối: lọc trạng thái, tìm theo từ khoá, phân trang, trạng thái cọc (`deposit.status`: khoá / giữ / cấn trừ / hoàn / giữ lại), đặt giá tự động (`auto_bid`).

## Ví (`/buyer/wallet`, `Ví_nạp_tiền_buyer.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | Số phiên đang khoá cọc ("Đang cọc trong 3 phiên") | Dùng `active` của `/bids/me/summary` ("Đang tham gia N phiên") |
| 🟡 | Ngân hàng phát hành, mã giao dịch phía VNPAY (`vnp_TransactionNo`) trong lịch sử nạp | Chi tiết chỉ có mã giao dịch hệ thống, giờ tạo, giờ ghi có / hạn thanh toán |
| 🟡 | Lịch sử biến động ví (trừ cọc, hoàn cọc, thanh toán), hiện chỉ có lịch sử **nạp** | Chỉ hiện lịch sử nạp tiền |
| 🔴 | Thanh toán Visa/Mastercard, PayPal | Hiện **SẮP CÓ**, không chọn được |

## Hồ sơ (`/buyer/profile`, `Hồ_sơ_buyer.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | Lịch sử thay đổi điểm uy tín và quy chế cộng/trừ điểm | Chỉ hiện điểm `rating` (thang 5) và số đánh giá |
| 🟡 | Xác thực số điện thoại bằng OTP | Không hiện nhãn "OTP đã xác thực" |
| 🟡 | Tải lên ảnh đại diện (có `avatar_url` nhưng không có API upload) | Hiện ảnh nếu có, không thì chữ cái đầu |
| ⚪ | eKYC, "Người mua VIP", hạng AAA, "Kênh bảo mật ưu tiên", Concierge VIP | Bỏ. Thay bằng khối "Cần hỗ trợ?" dẫn tới Hướng dẫn / Giới thiệu |

Đã có và đã nối: sửa họ tên, SĐT, giới tính, ngày sinh (`PUT /profile/me`), sổ địa chỉ GHN (thêm/sửa/xoá/đặt mặc định). Độ hoàn thiện hồ sơ tính ở frontend từ dữ liệu thật.

## Danh sách đấu giá (`/buyer/auctions`, `Danh_sách_đấu_giá_buyer.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | Thống kê "Tổng giá trị lô", "Tỷ lệ khớp lệnh" | Thay bằng số phiên đang diễn ra / sắp kết thúc / sắp mở (từ `/auction/auction_tabs`) |
| ⚪ | Chế độ xem dạng danh sách (grid/list), nhãn PREMIUM/ONLINE, dòng phụ "Bảo chứng Genève" | Chỉ có dạng lưới, dùng thẻ phiên chung với trang khách |

Đã có và đã nối: tìm kiếm, danh mục, khoảng giá (định sẵn + tuỳ chỉnh), tình trạng, 5 tab trạng thái có số đếm, sắp xếp, phân trang, theo dõi (`POST/DELETE /watchlist`).

## Phòng đấu giá + Đặt cọc (`/auction/:id`, `Trang_đấu_giá_buyer.html`, `Model_đặt_cọc_buyer.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | Số người đang xem phiên | Bỏ |
| 🟡 | Mã biên nhận đặt cọc dạng thân thiện, "thẻ đấu giá (paddle)" của chính mình | Hiện `deposit_id` và giờ đặt cọc; bí danh người đặt lấy từ `bidder_alias` |
| 🟡 | Kết quả phiên trong hộp thoại "Phiên đã kết thúc" (giá búa, người thắng, tổng lượt) khi mở từ phòng | Hộp thoại chỉ báo đã đóng; kết quả xem ở bảng đặt giá và lịch sử |
| 🟡 | Đặt giá tự động: **backend đã có** `/auto-bids`, nhưng thiết kế ghi "Sắp ra mắt" | Hiện dòng "Đặt giá tự động · SẮP CÓ". Khi muốn bật chỉ cần làm UI, không cần backend |
| ⚪ | "Nhắn tin riêng" với người bán, "Phóng to 4K", "Đổi phương thức thanh toán khác" khi thiếu số dư | Bỏ. Thiếu số dư thì dẫn sang Ví với số tiền còn thiếu điền sẵn |

Đã có và đã nối: dữ liệu phòng + SSE cập nhật trực tiếp, đặt cọc (đủ / thiếu số dư / thành công / phiên đã kết thúc), đặt giá (+1/+2/+5 bước, xác nhận giá cao bất thường), Mua ngay (và đề xuất Mua ngay khi giá nhập ≥ giá Mua ngay), khoá đặt giá khi là người bán, biểu đồ giá, bảng lịch sử đặt giá công khai.

## Thanh toán đấu giá (`/auction/:id/pay`, `Thanh_toán_đấu_giá_buyer.html`)

Frontend cũ gọi `GET/POST /auctions/{id}/winner-payment`, **API này không tồn tại ở backend** (chỉ chạy được với mock). Đã chuyển sang luồng thật đang có:
`POST /carts/items` → `PATCH /carts/selection` (chỉ chọn lô này) → `POST /payments/checkouts` → `POST /checkouts/{id}/shipping-quote` (GHN) → `POST /checkouts/{id}/pay` (ví hoặc VNPAY).

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | Trạng thái thanh toán của 1 phiên thắng (đã trả / chưa / quá hạn) để mở trang mà không phải tạo checkout | Trang tự tạo (hoặc dùng lại) checkout khi mở. Quá hạn tính từ `end_time + 24h` |
| 🟡 | Số điểm uy tín bị trừ, lý do khi quá hạn | Chỉ ghi "tiền cọc bị giữ lại và bị trừ điểm uy tín" |
| ⚪ | "Chuyển khoản trực tiếp cho Hội đồng Bảo chứng", "Bảo hiểm Smart Escrow", "Phí dịch vụ sàn", "In hoá đơn PDF" | Bỏ. Có nút tải biên nhận dạng văn bản |
| ⚙️ | **Cấu hình:** biến môi trường `VNPAY_RETURN_URL` của backend cần trỏ về `http://localhost:1000/buyer/payment` để VNPAY quay về trang trạng thái | Chưa thấy giá trị này trong repo |

Có thêm so với thiết kế (vì backend hỗ trợ): thanh toán bằng **ví**, dòng **thuế VAT**, phiên checkout giữ giá có hạn và nút tạo lại.

## Chờ VNPAY + Đặt hàng hoàn tất (`/buyer/payment`, `Thanh_toán_VNPAY_buyer.html`, `Đặt_hàng_complete_buyer.html`)

Dùng checkout hiện tại: `pending` → chờ VNPAY (đồng hồ tới `expiresAt`, tự kiểm tra lại mỗi 5 giây), `paid` → đơn đã ghi nhận + vận đơn GHN (`/shipment`).

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | Huỷ đơn khi đang chờ VNPAY | Bỏ nút "Huỷ đơn hàng" |
| 🔴 | Trạng thái đơn sau khi tạo vận đơn (đang giao, đã giao), người bán xác nhận đơn | Tiến trình 4 bước chỉ đánh dấu được "Đã thanh toán" và "Tạo vận đơn GHN" |
| 🟡 | Mã QR VNPAY nhúng trong trang | Nút mở cổng VNPAY (`paymentUrl`) |
| 🟡 | Gửi email xác nhận đơn | Không nhắc tới email đã gửi |

## Mua ngay (`/buyer/mua-ngay`, `Mục_mua_ngay_buyer.html`, `Chi_tiết_mua_ngay_buyer.html`, `Thanh_toán_cod_buyer.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | **API đặt mua sản phẩm giá cố định** (giữ hàng 15 phút khi trả VNPAY). Giỏ hàng backend chỉ nhận lô đấu giá đã thắng | Nút "Đặt mua · Sắp có" |
| 🔴 | **Thanh toán COD**: backend chỉ có ví và VNPAY | Không làm trang `Thanh_toán_cod_buyer`; lựa chọn COD chỉ hiển thị ở trang chi tiết |
| 🟡 | Lọc theo thương hiệu, tình trạng, phương thức giao trong `/product/product_list` | Chỉ lọc từ khoá, danh mục, khoảng giá, sắp xếp |
| 🟡 | Yêu thích sản phẩm Mua ngay (watchlist hiện chỉ cho phiên đấu giá) | Nút trái tim trên thẻ vẫn là của trang khách |

## Đơn mua (`/buyer/orders`, `Quản_lí_đơn_buyer.html`)

Chưa có `GET /orders` nên mỗi **phiên đã thắng** (`GET /bids/me?status=WON`, tải lần lượt 50 dòng/trang) được hiển thị như một đơn. Trạng thái suy từ tiền cọc: `HELD`/`LOCKED` → chờ thanh toán (còn hạn 24h) hoặc quá hạn; `CLEARED` → đã thanh toán; `FORFEITED` → quá hạn; `REFUNDED` → đã huỷ.

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | `GET /orders` gồm cả đơn **Mua ngay** giá cố định, mã đơn, phương thức thanh toán, tổng tiền thực trả | Chỉ có đơn từ đấu giá; số tiền hiển thị là giá gõ búa |
| 🔴 | Trạng thái giao nhận: chờ người bán xác nhận, chờ lấy hàng, đang giao, đã giao, hoàn tất, trả hàng | Chỉ có tab Chờ thanh toán / Đã thanh toán / Quá hạn / Đã huỷ |
| 🔴 | Huỷ đơn (người mua yêu cầu, người bán duyệt, hoàn tiền), "Đã nhận hàng", đánh giá | Bỏ các nút này |
| 🟡 | Lọc theo phương thức thanh toán | Bỏ ô lọc phương thức; có tìm kiếm + sắp xếp (làm ở frontend) |

## Chi tiết đơn (`/buyer/orders/:auctionId`, `Chi_tiết_đơn_buyer.html`)

Dùng phiên đã thắng + checkout gần nhất (nếu đúng lô này) để lấy biên nhận, địa chỉ và mã vận đơn GHN.

| Mức | Thiếu gì |
|---|---|
| 🔴 | `GET /orders/{id}`: hiện chỉ đọc được theo **mã phiên checkout** (`/payments/checkouts/{id}`) |
| 🔴 | Đồng bộ trạng thái giao hàng từ GHN (webhook hoặc tra cứu định kỳ). Vận đơn chỉ tới `CREATED`, các cột `shipped_at`, `delivered_at`, `estimated_delivery_date` chưa bao giờ được ghi |
| 🔴 | Hủy đơn, người bán xác nhận đơn, trả hàng: chưa có API và quy tắc nghiệp vụ |
| 🟡 | Ghi chú giao hàng, phân loại địa chỉ |
| 🟡 | Biên nhận / địa chỉ / vận đơn của **đơn cũ**: chỉ xem được khi checkout gần nhất đúng là lô đó (`/checkouts/current` hoặc mã lưu trong phiên trình duyệt) |
| ⚪ | "Smart Contract Escrow", "Mã bảo chứng", "GPS Secure Track", "Vault Express", "Miễn phí VIP" |

## Trả hàng (`/buyer/orders/:auctionId/tra-hang`, `/buyer/returns`, `Tạo_đơn_trả_hàng_buyer.html`, `Chi_tiết_trả_hàng.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | `POST /returns` (lý do, mô tả, đơn), tải ảnh/video bằng chứng | Form đủ bước + kiểm tra hợp lệ (lý do, mô tả ≥ 20 ký tự, ít nhất 1 tệp, cam kết), xem trước tệp tại máy; nút gửi **"Sắp có"** |
| 🔴 | Thời điểm giao hàng thành công để tính hạn 7 ngày | Chỉ cho mở form với đơn đã thanh toán; chưa kiểm tra hạn 7 ngày |
| 🔴 | `GET /returns`, `GET /returns/{id}`: tiến trình 5 bước, kết luận duyệt/từ chối, trao đổi tin nhắn với hỗ trợ, phương thức hoàn tiền, địa chỉ thu hồi | Không làm trang **Chi tiết trả hàng** vì không có dữ liệu. `/buyer/returns` hiện trạng thái trống + quy trình + đơn đủ điều kiện |
| ⚪ | Concierge VIP, "Xuất biên bản PDF", "Hội đồng Phúc thẩm / Trọng tài" | Bỏ |

## Giỏ đồ (`/buyer/cart`, `/buyer/cart/thanh-toan`)

Dùng API `/carts` + `/payments/checkouts` có sẵn. Giỏ chỉ chứa **lô đấu giá đã thắng** (số lượng luôn 1).

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | Backend không tự đưa lô vừa thắng vào giỏ khi phiên kết thúc | Mỗi lần mở giỏ, frontend tải `/bids/me?status=WON` rồi gọi `POST /carts/items` cho các đơn "Chờ thanh toán" còn thiếu (gọi lại an toàn) |
| 🟡 | `GET /carts/cart_list` tối đa 50 dòng/trang | Gom tối đa 10 trang |
| 🔴 | Sản phẩm **Mua ngay** chưa thêm được vào giỏ (backend chỉ nhận lô thắng) | Giỏ chỉ hiện lô đấu giá |
| ⚪ | Voucher giỏ hàng (`POST /carts/vouchers` luôn trả 409) | Không hiện ô nhập voucher |
