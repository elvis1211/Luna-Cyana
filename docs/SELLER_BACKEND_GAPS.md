# Seller UI: phần backend còn thiếu

Giao diện Kênh người bán làm theo thiết kế Stitch (`docs/stitch/*_seller.html`) và **không sửa backend**.
Chỗ nào thiết kế cần dữ liệu mà backend chưa có thì ghi lại ở đây; trên giao diện, chỗ đó được ẩn đi, thay bằng số liệu thật, hoặc ghi "Sắp có".

Mức độ: 🔴 thiếu API, chức năng không chạy được · 🟡 có API nhưng thiếu trường hoặc phải làm vòng · ⚪ nội dung trang trí / marketing, bỏ khỏi giao diện.

## API backend đang có cho người bán

- `GET /product/my_products`, `GET|PUT|DELETE /product/{id}`, `POST /product/create_product`, `POST /product/{id}/submit-review`, `GET /product/{id}/review-history`, ảnh sản phẩm
- `GET /auction/my_auction_list` (`/seller/auctions`), `GET /auction/my_auction_summary`
- `GET /profile/me`

## Khung chung (header Kênh người bán)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | API thông báo người bán (đơn cần xác nhận, đề xuất ký gửi, giải ngân…) | Không hiện chuông thông báo |
| ⚪ | "Nhà thẩm định vàng", "VIP Concierge riêng", "Quy chuẩn niêm yết Sotheby's", "Cài đặt thanh toán ngân hàng" | Menu tài khoản chỉ còn: Hồ sơ, Điểm uy tín, Trang cửa hàng công khai, Hướng dẫn người bán, Đăng xuất |

## Tổng quan (`/seller/dashboard`, `Tổng_quan_seller.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | **Ký gửi**: frontend gọi `/seller/consignments`, `/consignments/{id}/…` nhưng backend **chưa có controller ký gửi** | Ô "Ký gửi đang xử lý" và việc cần làm từ ký gửi chỉ có dữ liệu ở chế độ mock; gọi thật thất bại thì ô ghi "Chưa kết nối được dữ liệu ký gửi" |
| 🔴 | API đơn bán (đơn chờ xác nhận, chờ bàn giao GHN, hạn xác nhận 30 phút) | Bỏ 2 ô "Đơn chờ xác nhận" / "Chờ bàn giao GHN"; thay bằng "Sản phẩm chờ duyệt", "Bị từ chối" |
| 🔴 | Tiền đang giữ (Escrow), lịch giải ngân 7 ngày, khiếu nại | Bỏ ô Escrow. Bảng "Bán gần đây & Giải ngân Escrow" đổi thành **"Phiên đã kết thúc gần đây"**: giá gõ búa + người thắng đã thanh toán hay chưa (`settlement_status`) |
| 🔴 | Đơn Mua ngay của người bán | Bảng chỉ có kênh "Đấu giá" |
| 🟡 | Danh sách phiên kết thúc tối đa 50 dòng mỗi trang | Tổng giá gõ búa chỉ tính 50 phiên gần nhất |
| ⚪ | "Premium Live", "Paddle dẫn đầu", "Bảo lưu tối thiểu", "Xuất sao kê ngân hàng", banner bảo chứng Vietcombank / Sotheby's | Bỏ |

## Kho (`/seller/inventory`, `Kho_seller.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | `GET /product/my_products` không lọc theo kho (`sales_channel`), trạng thái duyệt, danh mục; không sắp xếp theo giá / tồn kho | Tải tối đa 100 sản phẩm theo từ khoá rồi lọc, sắp xếp, phân trang ở trình duyệt. Người bán có trên 100 sản phẩm sẽ không thấy đủ |
| 🔴 | Sửa nhanh giá / số lượng ngay trên bảng "không cần duyệt lại" | Không làm ô sửa giá và nút +/− tồn kho trong bảng. Sửa giá/số lượng của sản phẩm đã duyệt đi qua form chỉnh sửa và tạo **bản sửa chờ duyệt** |
| 🔴 | "Ẩn bán" (tạm ngừng niêm yết) | Không có nút |
| 🟡 | Mã SKU riêng | Hiện mã sản phẩm (`product_id`) |
| ⚪ | "NFT Provenance", "bảo hiểm bảo chứng giá sàn", "Hội đồng phê duyệt 48H" | Bỏ |

## Thêm / sửa sản phẩm (`/seller/inventory/new`, `/seller/inventory/:id/edit`, `Thêm_sản_phẩm_seller.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | Biểu phí bán trực tiếp (phí sàn %, phí cổng thanh toán) để tính "ước tính bạn thực nhận" | Không hiện bảng phí; chưa có quy tắc phí nào trong hệ thống |
| 🔴 | Xoá ảnh đã tải lên; đổi ảnh của sản phẩm đã duyệt | Báo lỗi rõ ràng khi người bán thử làm (giữ như trước) |
| ⚪ | "Chuẩn HDR Luxury", "Chụp 360°", "Smart Contract Escrow", "Tổng đài Concierge", "Bảo hiểm 100% giá trị lưu kho", "12.000 nhà sưu tầm VIP" | Bỏ; thay bằng khung "Quy trình thẩm định" và "Mẹo chụp ảnh" |

## Chi tiết sản phẩm (`/seller/inventory/:id`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | `GET /product/{id}` và `GET /product/my_products` không báo **bản sửa đang chờ duyệt / không đạt** của sản phẩm đã duyệt: `review_status` vẫn là `APPROVED`, mã bản sửa chỉ có trong response của `PUT /product/{id}` (`revisionId`). Cần thêm `pending_revision { revision_id, status, submitted_at, reject_reason, payload }` hoặc `revision_status` vào hai API này | (20/11/2026) Frontend ghi nhớ bản sửa đã gửi trong `localStorage` rồi đối chiếu `GET /product/{id}/review-history` (có `revision_id`): chưa có quyết định = "Chờ duyệt bản sửa", `REJECTED` = "Bản sửa không đạt", `APPROVED` = bỏ ghi nhớ. Hạn chế: chỉ đúng trên trình duyệt đã gửi bản sửa; máy khác vẫn thấy "Đã duyệt" |
| 🟡 | Số lần gửi (`submission_no`) | Luôn hiện lần gửi 1; lịch sử thẩm định vẫn đủ các lần |

## Ký gửi đấu giá (`/seller/consignments`, `/seller/consignments/:id`, `.../relist`, `.../inbound`, `Quản_lí_đấu_giá_seller.html`, `Chi_tiết_kí_gửi_seller.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | **Toàn bộ API ký gửi chưa có ở backend**: `GET/POST /seller/consignments`, `GET /consignments/{id}`, đồng ý / xem lại đề xuất, rút hồ sơ, `POST /consignments/{id}/fee-payments` (VNPAY), `POST /seller/consignments/{id}/relist-requests`, `.../inbound/discrepancy-response` | 4 trang đã làm đủ giao diện và luồng; **chỉ chạy được ở chế độ mock**. Với backend thật, trang báo "Không tải được hồ sơ ký gửi" |
| 🔴 | Tạo đơn vận chuyển gửi kho (GHN inbound), nhật ký vận hành, biên bản sai lệch có ảnh | Chỉ có trong mock |
| 🟡 | Hạn phản hồi đề xuất (`respond_by`), hoa hồng (`commission_rate`), kết quả phiên trước (`last_auction`), khuyến nghị giá sàn mới, địa chỉ gửi/nhận, giá trị bảo hiểm | Các trường "đề xuất bổ sung" trong `types/consignment.ts`; ô nào thiếu dữ liệu thì ẩn |
| 🟡 | Bước giá (bid increment) trong đề xuất | Thiết kế có ô "Bước giá", đề xuất hiện chưa có trường này nên thay bằng ô "Hoa hồng khi bán được" |
| 🔴 | Thanh toán phí bằng thẻ / ví | Chỉ VNPAY như trước |
| ⚪ | "Chứng thư lưu trữ Escrow", "Hội đồng giám định quốc tế", "Lưu ký hầm Vault 24/7", "Bảo hiểm Chubb", "Tải bộ ảnh Studio", "NFT Provenance" | Bỏ |

| 🟡 | Danh sách ký gửi (`ConsignmentSummary`) không có giá đề xuất / giá sàn | Ô "Ước tính giá sàn" và dòng "Định giá kỳ vọng" của thiết kế đổi thành "Đã lên lịch phiên"; bảng không hiện giá |
| 🔴 | "In phiếu gửi GHN" | Nút dẫn tới trang theo dõi gửi kho (chưa có phiếu để in) |

Ghi chú nội dung: trang "Đấu giá lại" cũ ghi người thắng không thanh toán thì "chuyển lô cho người kế tiếp", mâu thuẫn với trang thanh toán của người mua ("Lô không chuyển cho người khác"). Đã đổi thành "xử lý theo quy định giữ cọc của người thắng"; cần BA chốt quy tắc.

## Phiên đấu giá (`/seller/auctions`, `/seller/auction/:id`, `Chi_tiết_đấu_giá_seller.html`)

Dùng API có sẵn: `GET /auction/my_auction_list`, `GET /auction/my_auction_summary`, `GET /auction/{id}/detail`, `PATCH /auction/cancel_auction/{id}` (frontend mới nối nút **Huỷ phiên** vào API này; chỉ hiện khi phiên chưa bắt đầu hoặc chưa có lượt đặt giá, bắt buộc nhập lý do).

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🟡 | Chi tiết phiên chỉ có tối đa vài lượt đặt giá gần nhất (`bid_history`), không phải toàn bộ | Biểu đồ diễn biến giá dựng từ các lượt có sẵn, ghi rõ "x / tổng y lượt" |
| 🟡 | Không cập nhật trực tiếp (SSE) cho trang người bán | Đếm ngược chạy ở trình duyệt; giá và lượt đặt chỉ mới khi tải lại trang |
| 🟡 | Số tiền cọc thực của người thắng và khoản 70% người bán nhận (quy tắc đã chốt DEC-05-14: chia 70% Seller / 30% sàn) | Hiện số **ước tính** = 70% × cọc 10% giá khởi điểm |
| 🔴 | Tạo vận đơn GHN cho người bán khi đã bán (gói Online), giải ngân sau 7 ngày | Kịch bản "Đã bán" hướng người bán sang mục Đơn bán (chưa có API) |
| ⚪ | "Tải chứng thư", hotline giám đốc sàn, "Escrow 256-bit", "Smart Contract" | Bỏ |

## Đơn bán (`/seller/orders`, `/seller/orders/:auctionId`, `Quản_lí_đơn_seller.html`, `Chi_tiết_đơn_seller.html`)

Backend **chưa có API đơn bán**. Mỗi phiên đã kết thúc có người thắng (`my_auction_list?tab=ENDED`) được coi là một đơn; trạng thái suy từ `settlement_status` + hạn 24 giờ: Chờ người mua thanh toán / Người mua đã thanh toán / Tịch thu cọc.

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | `GET /seller/orders`, `GET /seller/orders/{id}`: đơn Mua ngay, người mua, địa chỉ giao, thời điểm người mua thanh toán | Chỉ có đơn từ đấu giá; người mua hiện bí danh của lượt đặt giá; không có địa chỉ giao |
| 🔴 | Xác nhận đơn (30 phút, tự xác nhận), từ chối đơn, duyệt yêu cầu huỷ, trả hàng | Không có nút; ghi chú "sẽ có khi hệ thống hoàn thiện" |
| 🔴 | Tạo vận đơn GHN cho người bán, in phiếu giao, mã niêm phong | Nút "Tạo vận đơn GHN · Sắp có" (vô hiệu) |
| 🟡 | Mốc thời gian người mua thanh toán để đếm ngược 48/72 giờ bàn giao (SHIP-02) | Chỉ hiện quy tắc, không đếm ngược |
| ⚪ | "Smart Escrow", "Luna Seal", "Concierge", "OTP bưu tá", "GHN bọc thép" | Bỏ; giữ hướng dẫn đóng gói 3 bước |

## Doanh thu (`/seller/revenue`, `Doanh_thu_seller.html`)

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | API quyết toán / giải ngân: tiền đang giữ 7 ngày, tạm giữ do khiếu nại, đã chuyển, ngày dự kiến chuyển | 4 ô thay bằng: người mua đã trả, chờ thanh toán, cọc tịch thu bạn nhận (ước tính), phiên không có người mua |
| 🔴 | Phí & hoa hồng thực trừ, thực nhận (net) | Bảng ghi "trước phí & hoa hồng" |
| 🔴 | Tài khoản ngân hàng nhận tiền, xuất CSV, chọn tháng | Không có; tab "Tài khoản nhận tiền" để "Sắp có" |
| ⚪ | Phí "6% + 3.000 ₫/lệnh", "Vietcombank", "COD bọc thép" | Bỏ (chưa có biểu phí chốt) |

Biểu đồ cột: tổng giá gõ búa các phiên người mua đã thanh toán, 6 tháng gần nhất (một chuỗi, một màu, tooltip khi rê chuột).

## Hồ sơ người bán (`/seller/profile`, `Hồ_sơ_seller.html`)

Dùng `GET/PUT /profile/me` và sổ địa chỉ `/user/addresses` (làm địa chỉ lấy hàng GHN).

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | Hồ sơ gian hàng riêng: tên gian hàng, loại hình kinh doanh, mô tả ngắn (sửa được), ảnh đại diện | "Tên hiển thị" = họ tên tài khoản; mô tả chỉ đọc từ hồ sơ công khai (mock) |
| 🔴 | `GET /sellers/{id}/profile` (hồ sơ công khai: ngày bắt đầu bán, giới thiệu, điểm uy tín) chưa có ở backend | Chỉ có ở mock |
| 🔴 | Cài đặt thông báo, tài khoản nhận tiền | Tab "Sắp có" |
| ⚪ | "Nhà thẩm định vàng", "Smart Escrow cấp 4", "Xếp hạng bảo hiểm GHN AAA+", "Viettel VIP" | Bỏ |

## Điểm uy tín (`/seller/trust`, `Điểm_uy_tín_seller.html`)

Quy tắc lấy từ `docs/business-rules.md` (REP-01 → REP-07: khởi điểm 100, +2, −10, −20, −30).

| Mức | Thiếu gì | UI hiện tại |
|---|---|---|
| 🔴 | API điểm uy tín người bán và lịch sử biến động (REP-07) | Điểm đọc từ hồ sơ công khai (chỉ mock); lịch sử để trạng thái trống |
| 🟡 | REP-08: ngưỡng cảnh báo / hạn chế / khoá **chưa chốt** | Không hiện các hạng "Kim cương / Chuẩn / Cảnh báo / Đình chỉ" của thiết kế; ghi "đang hoàn thiện" |
| ⚪ | "Chứng thư tín nhiệm", "Xuất đối soát", "0% phí lưu kho", mức trần 120 điểm | Bỏ |
