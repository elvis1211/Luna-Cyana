# Business Rules của Nexus

Cập nhật: 2026-11-04 (bổ sung các quy tắc tương lai nhãn **Đã chốt**). Phần "Hiện tại" được đọc từ mã nguồn trên nhánh `staff`, gồm cả các thay đổi chưa commit. Phần kiểm duyệt đấu giá, sửa sản phẩm và phân quyền Staff/Admin đã được chạy thử trên database tạm; các phần còn lại chưa được kiểm chứng bằng cách chạy ứng dụng.

## Cách đọc

Mỗi chức năng có hai phần:

- **Hiện tại:** quy tắc mà mã nguồn đang áp dụng, cùng các điểm thiếu hoặc lệch.
- **Tương lai:** quy tắc chưa được xây dựng.

Mã quy tắc: `BR` là quy tắc hiện tại, `GAP` là điểm thiếu hoặc lệch, `FR` là quy tắc tương lai.

Nguồn của quy tắc tương lai:

| Nhãn | Ý nghĩa |
| --- | --- |
| **Đã dự kiến** | Đã có trong [API_LIST_FULL.md](../API_LIST_FULL.md) |
| **Đã chốt** | Nhóm đã quyết định, chưa xây dựng |
| **Đề xuất** | Đề xuất khi viết tài liệu này, nhóm chưa chốt |

Mọi con số trong các dòng **Đề xuất** chỉ là giá trị khởi điểm để nhóm thảo luận.

## Việc cần xử lý trước

| Mã | Mức độ | Vấn đề | Hậu quả |
| --- | --- | --- | --- |
| [GAP-SHIP-01](#10-vận-chuyển) | Chặn luồng chính | GHN từ chối đơn trên 5.000.000 VND và chưa có cách giao hàng khác | Đơn trên 5.000.000 VND không thanh toán được |
| [GAP-CLOSE-03](#7-chốt-phiên) | Mất tiền | Người thắng không thanh toán thì cọc vẫn `HELD` | Tiền bị kẹt, lô không được xử lý tiếp. Hướng xử lý: FR-CLOSE-01, FR-CLOSE-04 |
| [GAP-ORD-02](#11-đơn-hàng-và-quyết-toán) | Thiếu nghiệp vụ | Người bán không nhận được tiền | Luồng tiền chưa khép kín |
| [GAP-CLOSE-01](#7-chốt-phiên) | Sai nghiệp vụ | Giá sàn không được áp dụng khi chốt phiên | Lô vẫn bán dưới giá sàn |
| [GAP-BID-01](#6-đặt-giá-và-đấu-giá-tự-động) | Sai nghiệp vụ | Tắt gia hạn nhưng phiên vẫn gia hạn | Tuỳ chọn của người bán không có tác dụng |
| [GAP-AUC-04](#4-phiên-đấu-giá) | Bảo mật | API xem chi tiết phiên của người bán không kiểm tra chủ sở hữu | Mọi tài khoản đã đăng nhập xem được phiên của người khác, kể cả phiên chưa duyệt |

## Việc cần xử lý sau

| Mã | Mức độ | Vấn đề | Hậu quả |
| --- | --- | --- | --- |
| [GAP-SHIP-02](#10-vận-chuyển) | Chặn luồng chính | Người bán không có chỗ nhập cân nặng và kích thước | GHN không báo được phí giao hàng |
| [GAP-AUC-03](#4-phiên-đấu-giá) | Mất tiền | Huỷ phiên không hoàn cọc đã khoá | Tiền người mua bị giữ vô thời hạn |

---

## 1. Tài khoản và xác thực

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-AUTH-01 | Email và tên đăng nhập là duy nhất, không phân biệt hoa thường. Email được lưu bằng chữ thường. |
| BR-AUTH-02 | Tên đăng nhập dài 3–100 ký tự, không có khoảng trắng. Số điện thoại có dạng `0` hoặc `+84` và 9 chữ số. |
| BR-AUTH-03 | Mật khẩu có ít nhất 8 ký tự, gồm chữ thường, chữ hoa, chữ số, ký tự đặc biệt, và không quá 72 byte. |
| BR-AUTH-04 | Khi đăng ký, người dùng chọn `BUYER` hoặc `SELLER` (mặc định `BUYER`). Vai trò có hiệu lực ngay, không cần duyệt. Không đăng ký công khai được `STAFF` hay `ADMIN`. |
| BR-AUTH-05 | Phải xác thực OTP qua email mới đăng nhập được. Tài khoản bị khoá không đăng nhập được. |
| BR-AUTH-06 | OTP có 6 chữ số, hết hạn sau 5 phút và cho nhập tối đa 5 lần. Mã mới làm mã cũ mất hiệu lực. |
| BR-AUTH-07 | Mỗi tài khoản, theo từng mục đích, chỉ được gửi lại OTP sau 60 giây và tối đa 5 lần trong 24 giờ. |
| BR-AUTH-08 | Đăng ký, gửi lại OTP và quên mật khẩu: mỗi loại tối đa 10 lần mỗi giờ trên một IP. |
| BR-AUTH-09 | Sai mật khẩu 5 lần trên cùng cặp email và IP thì bị chặn 15 phút. |
| BR-AUTH-10 | Quên mật khẩu không tiết lộ email có tồn tại hay không. Đặt lại mật khẩu sẽ thu hồi mọi phiên đăng nhập cũ. |
| BR-AUTH-11 | Access token sống 15 phút, refresh token 7 ngày và được xoay vòng mỗi lần dùng. Cả hai nằm trong cookie. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-AUTH-01 | `refresh` không kiểm tra tài khoản bị khoá, nên tài khoản đã khoá vẫn có thể lấy token mới. |
| GAP-AUTH-02 | Chưa có màn hình hay API quản trị để khoá hoặc mở khoá tài khoản. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-AUTH-01 | Đã dự kiến | Quản trị viên quản lý vai trò và quyền, gán quyền theo vai trò hoặc riêng cho từng người. Không xoá vai trò hệ thống hay vai trò đang được gán. |
| FR-AUTH-02 | Đã dự kiến | Xoá người dùng là xoá mềm. Đổi mật khẩu thì mật khẩu mới phải khác mật khẩu cũ. |
| FR-AUTH-03 | Đề xuất | Tài khoản bị khoá hoặc bị vô hiệu thì mọi phiên đăng nhập hết hiệu lực ngay. |
| FR-AUTH-04 | Đề xuất | Tài khoản `SELLER` phải được duyệt trước khi tạo phiên đấu giá. |
| FR-AUTH-05 | Đề xuất | Người dùng phải đủ 18 tuổi mới được đăng ký cọc và đặt giá. |

---

## 2. Hồ sơ và địa chỉ

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-PROF-01 | Họ tên và số điện thoại là bắt buộc. Giới tính là `MALE`, `FEMALE` hoặc `OTHER`. |
| BR-PROF-02 | Khi lưu địa chỉ trong hồ sơ, phải nhập đủ mọi trường địa chỉ. |
| BR-PROF-03 | Địa chỉ giao hàng lúc thanh toán được lưu riêng, độc lập với địa chỉ trong hồ sơ. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-PROF-01 | Đã dự kiến | Người dùng có nhiều địa chỉ, với một địa chỉ mặc định. |
| FR-PROF-02 | Đề xuất | Dùng chung một sổ địa chỉ cho hồ sơ và thanh toán. Đơn hàng vẫn giữ bản sao địa chỉ tại thời điểm đặt. |

---

## 3. Sản phẩm và tồn kho của người bán

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-PROD-01 | Chỉ `SELLER` được tạo sản phẩm, xem danh sách của mình, sửa, tải ảnh và xoá. |
| BR-PROD-02 | Quyền sở hữu sản phẩm được xác định qua bản ghi tồn kho của người bán. |
| BR-PROD-03 | Tên sản phẩm là bắt buộc, mô tả dài 25-250 ký tự, giá phải lớn hơn 0, số lượng không âm. Danh mục phải tồn tại và đang `ACTIVE`. |
| BR-PROD-04 | Sản phẩm mới có trạng thái `ACTIVE`. Không chọn kho thì dùng kho đầu tiên. Không nhập SKU thì tự sinh `SKU-<id>`. |
| BR-PROD-05 | Mỗi sản phẩm có tối đa 5 ảnh, mỗi ảnh tối đa 2 MB, định dạng JPEG, PNG, WebP hoặc TIFF. |
| BR-PROD-06 | Không xoá được sản phẩm đang có tồn kho giữ chỗ, đã từng vào phiên đấu giá, đơn hàng, giỏ hàng hoặc chiến dịch. |
| BR-PROD-07 | Người bán sửa được sản phẩm của mình, trừ khi sản phẩm đang trong phiên `PENDING_REVIEW`, `SCHEDULED` hoặc `ACTIVE`. Số lượng không được thấp hơn phần đang giữ chỗ. Giữ nguyên danh mục đã ngừng hoạt động thì được, nhưng không chuyển sang danh mục đó. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-PROD-01 | API_LIST ghi sản phẩm mới là `DRAFT`, mã nguồn lại đặt `ACTIVE`. |
| GAP-PROD-02 | Có thể tạo sản phẩm với số lượng 0 rồi đem đấu giá. Lỗi chỉ xuất hiện khi người thắng thanh toán. |
| GAP-PROD-03 | Chưa xoá được ảnh đã tải lên, khi sửa chỉ thêm được ảnh mới. |
| GAP-PROD-04 | Sản phẩm không có thời gian cập nhật, nên "Last Updated" luôn hiện ngày tạo. |
| GAP-PROD-05 | Sản phẩm cũ có mô tả dưới 25 ký tự vẫn tồn tại; khi sửa phải viết lại mô tả cho đủ dài. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-PROD-01 | Đã dự kiến | Sản phẩm đi theo `DRAFT` → `ACTIVE` → `INACTIVE`. Không kích hoạt được sản phẩm hết tồn kho. |
| FR-PROD-02 | Đã dự kiến | Tồn kho khả dụng = tổng − giữ chỗ − không dùng được. Giá trị này được tính ra, không cho nhập tay. |
| FR-PROD-03 | Đã dự kiến | Giữ chỗ có thời hạn và đi qua `RESERVED`, `COMMITTED`, `RELEASED`, `EXPIRED`. Mọi biến động ghi vào sổ cái không sửa được. |
| FR-PROD-04 | Đề xuất | Bắt buộc nhập cân nặng và kích thước đóng gói trước khi đưa sản phẩm vào phiên đấu giá. |
| FR-PROD-05 | Đề xuất | Lưu người bán ngay trên sản phẩm, thay vì suy ra từ tồn kho. |
| FR-PROD-06 | Đã chốt | Khi thêm sản phẩm vào tồn kho, người bán bắt buộc chọn kênh bán: `AUCTION` (đem đấu giá) hoặc `MARKET` (bán giá cố định, như một cửa hàng bán nhiều mặt hàng thông thường). |
| FR-PROD-07 | Đã chốt | Sản phẩm `AUCTION` chỉ được đưa vào phiên đấu giá, không hiện ở cửa hàng. Sản phẩm `MARKET` không được đưa vào phiên đấu giá; người mua thêm vào giỏ với số lượng tuỳ chọn (không vượt tồn kho khả dụng) và thanh toán theo giá người bán niêm yết. |
| FR-PROD-08 | Đề xuất | Chỉ đổi kênh bán khi sản phẩm không có phiên `PENDING_REVIEW`, `SCHEDULED`, `ACTIVE`, không có tồn kho giữ chỗ và không nằm trong giỏ hay đơn đang xử lý. |

---

## 4. Phiên đấu giá

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-AUC-01 | Trạng thái gồm `DRAFT`, `PENDING_REVIEW`, `REJECTED`, `SCHEDULED`, `ACTIVE`, `ENDED`, `CANCELLED`. Seller lưu nháp (`DRAFT`) hoặc gửi duyệt (`PENDING_REVIEW`); chỉ Staff/Admin mới duyệt sang `SCHEDULED` hoặc từ chối sang `REJECTED` kèm lý do. Seller sửa phiên đã duyệt thì phải duyệt lại. |
| BR-AUC-02 | Hệ thống kiểm tra mỗi 5 giây và mở các phiên đã đến giờ. |
| BR-AUC-03 | Sản phẩm phải thuộc tồn kho của người bán và không có phiên `PENDING_REVIEW`, `SCHEDULED` hoặc `ACTIVE` khác. |
| BR-AUC-04 | Giá khởi điểm lấy từ giá seller nhập ở inventory và được cập nhật lại mỗi lần seller sửa phiên; phải lớn hơn 0. Phiên không có tiêu đề riêng, luôn hiển thị tên sản phẩm. Người bán không nhập bước giá; hệ thống tự tính theo BR-BID-07. Giờ kết thúc phải sau giờ bắt đầu. Khi gửi duyệt, phiên phải bắt đầu trong tương lai. |
| BR-AUC-05 | Giá mua ngay, nếu có, phải cao hơn giá khởi điểm. Giá sàn, nếu có, phải từ giá khởi điểm trở lên. Mỗi lần sửa phiên, hai giá này được kiểm tra lại theo giá sản phẩm hiện tại. |
| BR-AUC-06 | Gia hạn được bật mặc định. |
| BR-AUC-07 | Chỉ sửa được phiên `DRAFT`, `PENDING_REVIEW`, `REJECTED`, hoặc phiên `SCHEDULED` chưa đến giờ bắt đầu. |
| BR-AUC-08 | Người bán huỷ được phiên chưa kết thúc, trừ phiên `ACTIVE` đã có giá. |
| BR-AUC-09 | Người mua không thấy phiên `DRAFT`, `PENDING_REVIEW`, `REJECTED`. Danh sách công khai cũng ẩn phiên `CANCELLED`. |
| BR-REVW-01 | Duyệt và từ chối chỉ áp dụng cho phiên `PENDING_REVIEW`. Quyết định lần hai, hoặc quyết định sau khi Staff khác đã xử lý, trả 409. Hai yêu cầu đồng thời chỉ một yêu cầu thành công nhờ khoá dòng dữ liệu. |
| BR-REVW-02 | Duyệt: phiên phải chưa đến giờ bắt đầu và sản phẩm không có phiên còn hiệu lực khác. Phiên quá giờ bắt đầu vẫn nằm trong hàng chờ, Staff từ chối để người bán đặt lại giờ. |
| BR-REVW-03 | Từ chối: bắt buộc có lý do, tối đa 500 ký tự. Người bán thấy lý do, sửa rồi gửi duyệt lại được. |
| BR-REVW-04 | Hệ thống lưu người quyết định và thời điểm quyết định. Không được tự duyệt phiên của chính mình. |
| BR-REVW-05 | Duyệt thành công phát sự kiện `AuctionApproved` (trong tiến trình) và gửi email cho người bán sau khi lưu. Email lỗi chỉ ghi log, không ảnh hưởng việc duyệt. |
| BR-REVW-06 | `submitted_at` được ghi mỗi lần gửi duyệt, kể cả gửi lại sau khi bị từ chối hoặc sau khi sửa phiên đã duyệt. Sửa phiên đang chờ duyệt giữ nguyên vị trí trong hàng; đưa về `DRAFT` thì xoá giá trị này. |
| BR-REVW-07 | Hàng chờ xếp theo `submitted_at` tăng dần; danh sách đã từ chối xếp theo thời điểm từ chối mới nhất. Tìm theo mã phiên hoặc tên sản phẩm; lọc theo danh mục, tên người bán, khoảng ngày gửi theo giờ Việt Nam. |
| BR-REVW-08 | Bộ đếm gồm số phiên chờ duyệt, đã duyệt và đã từ chối trong hôm nay theo giờ Việt Nam, không phụ thuộc bộ lọc. |
| BR-REVW-09 | Trang chi tiết kiểm duyệt hiển thị giá sàn cho Staff, bước giá, tiền cọc, điểm đánh giá, tổng số phiên và số phiên đã huỷ của người bán. Mở trang không đổi trạng thái và không tính lượt xem. |
| BR-REVW-10 | Danh sách kiểm tra gồm 5 mục: ảnh thật, mô tả đúng, giá hợp lý, không phải hàng cấm, lịch hợp lệ. Danh sách chỉ hỗ trợ trên màn hình, không được lưu và không chặn việc duyệt. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-AUC-01 | Giá mua ngay chỉ được lưu và hiển thị, chưa có luồng mua ngay. |
| GAP-AUC-02 | Khi sửa phiên: đổi giờ bắt đầu sang quá khứ mà không gửi kèm `status` thì không bị chặn ở bước sửa, chỉ bị chặn khi duyệt. |
| GAP-AUC-03 | **Huỷ phiên không hoàn cọc.** Người mua có thể đã cọc từ lúc `SCHEDULED`, hoặc khi phiên `ACTIVE` chưa có giá. |
| GAP-AUC-04 | `GET /auction/{id}/detail` không kiểm tra chủ sở hữu hay vai trò, nên mọi tài khoản đã đăng nhập biết ID đều xem được, kể cả phiên chưa duyệt. |
| GAP-AUC-05 | Lý do huỷ được truyền vào nhưng không được lưu. |
| GAP-AUC-06 | Tạo phiên không kiểm tra sản phẩm có đang `ACTIVE` và còn tồn kho không. |
| GAP-AUC-07 | Sửa phiên đã duyệt đưa phiên về chờ duyệt và ẩn với người mua, kể cả khi đã có người đặt cọc. Người đã cọc không được thông báo. |
| GAP-REVW-01 | Từ chối phiên không gửi email hay thông báo; người bán phải tự vào My Auctions để xem. |
| GAP-REVW-02 | Sự kiện `AuctionApproved` chỉ nằm trong bộ nhớ: máy chủ tắt đúng lúc thì email có thể mất, và chưa có lịch sử sự kiện. Việc gửi email thật chưa được kiểm chứng vì môi trường thử không có SMTP hợp lệ. |
| GAP-REVW-03 | Chưa có điểm uy tín (trang chi tiết chỉ hiện điểm đánh giá) và chưa có danh sách hàng cấm. |
| GAP-REVW-04 | API kiểm duyệt cho phép `ADMIN`, nhưng giao diện chuyển Admin ra khỏi `/staff/*` nên Admin chưa dùng được hàng chờ. |
| GAP-REVW-05 | Staff dùng chung hàng chờ, chưa có cơ chế nhận hay chia việc. Hai người có thể xem trùng một phiên; người quyết định sau nhận 409. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-AUC-01 | Đề xuất | Huỷ phiên phải hoàn toàn bộ cọc trong cùng giao dịch, lưu lý do và thông báo cho người đã cọc. |
| FR-AUC-02 | Đề xuất | Mọi thao tác xem, sửa, huỷ của người bán đều kiểm tra chủ sở hữu. |
| FR-AUC-03 | Đã chốt | **Mua ngay có thời gian chờ 10 phút.** Phiên có giá mua ngay thì người mua có cọc `LOCKED` bấm được "Mua ngay" khi giá hiện tại còn thấp hơn giá mua ngay. Lượt bấm được ghi như một lượt đặt giá bằng đúng giá mua ngay, và phiên luôn kết thúc 10 phút sau thời điểm bấm, thay cho giờ kết thúc cũ: phiên còn nhiều hơn 10 phút thì rút ngắn, còn ít hơn 10 phút thì kéo dài. Nút "Mua ngay" ẩn từ lúc đó. |
| FR-AUC-08 | Đã chốt | Trong 10 phút chờ, người khác vẫn đặt giá được (tối thiểu giá mua ngay + bước giá theo BR-BID-07) và phiên tiếp tục như đấu giá thường, kể cả gia hạn theo BR-BID-04 và đấu giá tự động. Hết 10 phút mà không ai đặt giá cao hơn thì người bấm mua ngay thắng với giá mua ngay. |
| FR-AUC-04 | Đề xuất | Phiên kéo dài từ 1 giờ đến 30 ngày. |
| FR-AUC-05 | Đề xuất | Tạo phiên yêu cầu sản phẩm `ACTIVE`, còn tồn kho khả dụng, và giữ chỗ tồn kho ngay khi phiên được lên lịch. |
| FR-AUC-06 | Đã dự kiến | Quản trị viên có thể huỷ phiên vi phạm. Danh sách có lọc theo tab, danh mục, giá, tình trạng và từ khoá. |
| FR-REVW-01 | Đề xuất | Staff bấm nhận phiên cũ nhất trong hàng chờ. Phiên đã nhận không ai khác quyết định được. |
| FR-REVW-02 | Đề xuất | Phiên đã nhận mà quá hạn (khởi điểm 2 giờ) thì tự trả về hàng chờ. Admin trả về hoặc giao lại được bất kỳ lúc nào. Khoá tài khoản Staff thì trả về mọi phiên người đó đang giữ. |
| FR-REVW-03 | Đề xuất | Cảnh báo phiên trong hàng chờ sắp đến giờ bắt đầu. |

---

## 5. Đặt cọc

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-DEP-01 | Cọc = 10% giá khởi điểm, làm tròn lên đến 10.000 VND, tối thiểu 10.000 VND và không vượt quá giá khởi điểm. |
| BR-DEP-02 | Đăng ký cọc được khi phiên `SCHEDULED` hoặc `ACTIVE` và chưa hết giờ. Người bán không được cọc phiên của mình. |
| BR-DEP-03 | Tiền cọc chuyển từ số dư sang số dư bị giữ của ví, và được ghi giao dịch `DEPOSIT_LOCK`. |
| BR-DEP-04 | Đăng ký lặp lại không trừ thêm tiền. Không đủ số dư thì bị từ chối. |
| BR-DEP-05 | Phải có cọc `LOCKED` mới được đặt giá hoặc bật đấu giá tự động. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-DEP-01 | Đặt cọc và đặt giá không kiểm tra vai trò `BUYER`, nên tài khoản `SELLER` và `ADMIN` có thể tham gia phiên của người khác (tài khoản chỉ có `STAFF` đã bị chặn). Nhóm cần chốt đây có phải chủ ý không. |
| GAP-DEP-02 | Ví chỉ được tạo khi người dùng mở trang ví, nên người chưa mở trang này sẽ nhận lỗi không đủ số dư. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-DEP-01 | Đã dự kiến | Mức cọc do người bán đặt theo từng phiên (`required_deposit_amount`). |
| FR-DEP-02 | Đề xuất | Tạo ví ngay khi xác thực tài khoản. |
| FR-DEP-03 | Đề xuất | Mức cọc tuỳ chỉnh không được thấp hơn mức tối thiểu của sàn. |
| FR-DEP-04 | Đã chốt | Người mua phải thanh toán đủ số tiền trước hạn thanh toán. Hết hạn mà đơn chưa `PAID` (chưa trả, hoặc trả thiếu) thì mất toàn bộ tiền cọc: cọc chuyển từ `HELD` sang tịch thu với giao dịch `DEPOSIT_FORFEIT`, không hoàn về ví. |

---

## 6. Đặt giá và đấu giá tự động

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-BID-01 | Chỉ đặt giá khi phiên `ACTIVE` và trong khung giờ. Người đặt phải xác nhận cam kết (`confirm_binding`). |
| BR-BID-02 | Giá đầu tiên tối thiểu bằng giá khởi điểm. Các giá sau tối thiểu bằng giá cao nhất + bước giá tính theo giá cao nhất đó (BR-BID-07). |
| BR-BID-03 | Người đang dẫn đầu không tự đặt giá cao hơn được. Người bán không đặt giá phiên của mình. |
| BR-BID-04 | Phiên bật `extended_bidding` (mặc định bật): giá đặt trong 5 phút cuối sẽ gia hạn phiên thêm 5 phút, tối đa 7 lần mỗi phiên. Hết lượt thì giá đặt muộn không gia hạn nữa. |
| BR-BID-05 | Mỗi phiên chỉ xử lý một lượt đặt giá tại một thời điểm, nhờ khoá dòng dữ liệu. Chờ khoá quá 2 giây thì trả 409 để người dùng thử lại. Mỗi người tối đa 5 lần đặt giá hoặc lưu auto-bid trong 10 giây, quá mức trả 429. |
| BR-BID-06 | Người tham gia được hiển thị dưới dạng `Paddle #...`, không hiện tên. |
| BR-BID-07 | Bước giá = 5% giá hiện tại, làm tròn còn 1 chữ số có nghĩa (chữ số thứ hai từ 5 trở lên thì làm tròn lên), tối thiểu 10.000đ. Giá hiện tại là giá cao nhất, hoặc giá khởi điểm khi chưa có giá nào. Bước giá thay đổi theo giá; chỉ bước giá được làm tròn, giá đặt thì không. Ví dụ: giá 1.234.000đ có bước 60.000đ, giá 1.500.000đ có bước 80.000đ. |
| BR-BID-08 | Giá đặt hoặc trần auto-bid quá 5 lần giá hiện tại phải xác nhận thêm (`confirm_high_amount`), thiếu thì trả 428. |
| BR-BID-09 | Phòng đấu giá nhận giá mới qua SSE (`GET /bids/room/{auction_id}/stream`), tối đa 1 lần mỗi giây cho mỗi phiên. Tab ẩn thì đóng kết nối. |
| BR-BID-10 | Gửi lại `place-bid` với cùng `Idempotency-Key` trên cùng phiên thì trả về bid gốc (200), không tạo bid mới. |
| BR-ABID-01 | Mỗi người có một cấu hình tự động trên mỗi phiên, chỉ tạo được khi phiên đang `ACTIVE`. |
| BR-ABID-02 | Người dùng chỉ nhập mức trần, không nhập bước giá; đấu giá tự động dùng bước giá theo BR-BID-07. Mức trần không thấp hơn giá tối thiểu kế tiếp. |
| BR-ABID-03 | Giá tự động = giá hiện tại + bước giá theo giá hiện tại (phiên chưa có giá thì bằng giá khởi điểm), và chỉ được đặt khi không vượt mức trần. Trần cao hơn được ưu tiên; bằng trần thì người đăng ký trước thắng. Trong cuộc đua giữa các auto-bid, người xếp hạng cao hơn mà trần không đủ bước kế tiếp vẫn thắng ở đúng mức trần. |
| BR-ABID-04 | Không theo nổi thì chuyển sang `LIMIT_EXCEEDED`. Sửa lại cấu hình sẽ bật lại. Phiên kết thúc thì chuyển sang `ENDED`. |
| BR-ABID-05 | Cuộc đua được tính trong bộ nhớ, mỗi lần xử lý chỉ ghi tối đa 2 dòng (lượt cuối của người thắng và lượt cao nhất của người thua ngay trước đó) và gia hạn tối đa một lần. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-BID-03 | `Paddle #<userId>` ở phía người mua để lộ ID thật của người dùng. Phía người bán lại dùng công thức khác, nên cùng một người có hai số paddle. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-BID-03 | Đề xuất | Dùng một mã paddle ngẫu nhiên, ổn định theo từng phiên, không suy ra được ID người dùng. |
| FR-BID-04 | Đã chốt | **Nút đặt giá nhanh.** Phòng đấu giá có 5 nút: +10%, +13%, +15%, +17%, +20%. Mỗi nút điền sẵn giá = giá hiện tại × (1 + tỉ lệ), để người mua không phải gõ số. Giá hiện tại hiểu như BR-BID-07. |
| FR-BID-05 | Đề xuất | Giá của nút đặt giá nhanh làm tròn lên đến 1.000đ. Nếu thấp hơn giá tối thiểu kế tiếp (ví dụ khi bước giá tối thiểu 10.000đ lớn hơn 10% giá hiện tại) thì dùng giá tối thiểu kế tiếp. Bấm nút chỉ điền giá; người mua vẫn xác nhận cam kết và lượt đặt giá đi qua mọi quy tắc của BR-BID. Giá hiện tại thay đổi qua SSE thì giá trên các nút cập nhật theo. |

---

## 7. Chốt phiên

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-CLOSE-01 | Hệ thống kiểm tra mỗi 5 giây và chốt các phiên `ACTIVE` đã hết giờ, mỗi phiên trong một giao dịch riêng. |
| BR-CLOSE-02 | Người thắng là người có giá hợp lệ cao nhất; bằng giá thì giá đặt trước thắng. Hệ thống lưu người thắng, giá búa và thời điểm chốt. |
| BR-CLOSE-03 | Cọc người thắng chuyển sang `HELD`. Cọc người khác được hoàn về ví với giao dịch `DEPOSIT_REFUND`. |
| BR-CLOSE-04 | Phiên không có giá vẫn chuyển `ENDED`, không có người thắng, và hoàn toàn bộ cọc. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-CLOSE-01 | **Giá sàn không được kiểm tra**, nên giá búa dưới giá sàn vẫn thắng. |
| GAP-CLOSE-02 | Nếu ví thiếu hoặc số dư bị giữ không khớp, việc hoàn cọc chỉ ghi log. Cọc vẫn `LOCKED` và không có cơ chế thử lại. |
| GAP-CLOSE-03 | **Người thắng không thanh toán thì không có gì xảy ra tiếp:** cọc vẫn `HELD`, lô bị kẹt, chưa có cơ chế tịch thu. |
| GAP-CLOSE-04 | Chưa có thông báo nào cho người thắng hoặc người bán. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-CLOSE-01 | Đã chốt | Quá hạn thanh toán: huỷ đơn, nhả tồn kho, tịch thu cọc theo FR-DEP-04 và chuyển lô cho người kế tiếp theo FR-CLOSE-04. |
| FR-CLOSE-02 | Đề xuất | Giá búa dưới giá sàn: phiên kết thúc với kết quả `RESERVE_NOT_MET`, không có người thắng, hoàn toàn bộ cọc. |
| FR-CLOSE-03 | Đề xuất | Hoàn cọc lỗi được đưa vào hàng đợi thử lại và báo cho quản trị viên. |
| FR-CLOSE-04 | Đã chốt | **Chuyển lô lần lượt cho người kế tiếp.** Người thắng không thanh toán thì lô được chuyển cho người có giá cao thứ 2; người thứ 2 không thanh toán thì chuyển cho người thứ 3, và cứ thế tiếp tục. Xếp hạng theo giá cao nhất của mỗi người (mỗi người chỉ một suất), bằng giá thì người đặt trước xếp trên. |
| FR-CLOSE-06 | Đề xuất | Người kế tiếp mua ở đúng giá cao nhất mà họ đã đặt, có 24 giờ để thanh toán, và được thông báo khi lô chuyển sang họ. Bỏ qua người có giá dưới giá sàn hoặc tài khoản bị khoá. Hết người hợp lệ thì phiên kết thúc không có người mua và sản phẩm được nhả lại cho người bán. |
| FR-CLOSE-05 | Đề xuất | Chia tiền cọc bị tịch thu giữa sàn và người bán. Nhóm cần chốt tỉ lệ. |

---

## 8. Giỏ hàng

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-CART-01 | Chỉ `BUYER` dùng giỏ hàng. Giỏ chỉ chứa lô đã thắng, chưa có đơn, số lượng luôn là 1. |
| BR-CART-02 | Hạn thanh toán là 24 giờ sau khi phiên kết thúc (cấu hình `app.cart.payment-window-hours`). |
| BR-CART-03 | Quá hạn thì lô chuyển `EXPIRED`, bị bỏ chọn, và bị xoá sau thêm 24 giờ. |
| BR-CART-04 | Lô hết hạn hoặc không còn khả dụng không chọn được và không thanh toán được. |
| BR-CART-05 | Giá trên giỏ phải khớp giá búa. Lệch giá thì lô là `UNAVAILABLE`. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-CART-01 | Lô thắng không tự vào giỏ khi chốt phiên, và người thắng phải được đưa vào giỏ qua `POST /carts/items`. Cần xác nhận giao diện có gọi API này ở đâu. |
| GAP-CART-02 | Frontend khai báo API sửa, xoá và đăng ký báo có hàng, nhưng `CartController` không có các endpoint này. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-CART-01 | Đề xuất | Khi chốt phiên, lô thắng tự vào giỏ và hiển thị đồng hồ đếm ngược hạn thanh toán. |
| FR-CART-02 | Đề xuất | Không cho xoá lô đã thắng khỏi giỏ, vì đó là nghĩa vụ thanh toán. Thay vào đó có thao tác từ chối mua, kèm hậu quả mất cọc. |
| FR-CART-03 | Đề xuất | Gửi nhắc nhở thanh toán trước hạn 12 giờ và 1 giờ. |
| FR-CART-04 | Đã chốt | Giỏ hàng chứa thêm sản phẩm `MARKET` (FR-PROD-07): người mua tự thêm, sửa số lượng và xoá. Sản phẩm `MARKET` không có hạn thanh toán và không trừ cọc. |

---

## 9. Thanh toán, voucher và ví

### Hiện tại: thanh toán

| Mã | Quy tắc |
| --- | --- |
| BR-PAY-01 | Phiên thanh toán sống 15 phút, nhưng không vượt quá hạn của lô sớm nhất trong giỏ. |
| BR-PAY-02 | Tổng tiền = tạm tính − giảm giá + VAT + phí giao hàng − cọc. Kết quả không được âm. |
| BR-PAY-03 | VAT = 10% × (tạm tính − giảm giá), làm tròn đến đồng. |
| BR-PAY-04 | Tổng tiền phía máy khách gửi lên phải khớp với tổng tính lại ở máy chủ. Lệch thì bị từ chối. |
| BR-PAY-05 | Cùng một khoá idempotency trả về cùng phiên. Gửi lại với thông tin khác thì bị từ chối. |
| BR-PAY-06 | Đang dùng được: ví Nexus và VNPay. Thẻ và PayPal hiển thị nhưng bị tắt. |
| BR-PAY-07 | Ví: trừ tiền và tạo đơn `PAID` ngay trong một giao dịch. |
| BR-PAY-08 | VNPay: tạo đơn `PAYMENT_PENDING` và giữ tồn kho. Chỉ thông báo IPN đã xác thực chữ ký và đúng số tiền, hoặc kết quả truy vấn đối soát, mới xác nhận được thanh toán. |
| BR-PAY-09 | Hệ thống đối soát các giao dịch VNPay đang chờ, chạy mỗi phút, mỗi giao dịch truy vấn lại cách nhau 5 phút. |
| BR-PAY-10 | VNPay thất bại: đơn `FAILED`, nhả tồn kho, trả voucher. Người mua phải bắt đầu lại. |
| BR-PAY-11 | Cọc lớn hơn giá lô thì không thanh toán được và phải liên hệ hỗ trợ. |

### Hiện tại: voucher

| Mã | Quy tắc |
| --- | --- |
| BR-VOU-01 | Mã không phân biệt hoa thường, phải đang bật và trong thời hạn. Mỗi phiên thanh toán dùng một mã. |
| BR-VOU-02 | Có loại giảm cố định và giảm theo %, có giá trị đơn tối thiểu, mức giảm tối đa, tổng lượt dùng và lượt dùng mỗi người (mặc định 1). |
| BR-VOU-03 | Mức giảm không vượt quá tạm tính. |
| BR-VOU-04 | Mã được giữ chỗ khi bắt đầu trả tiền, thành `USED` khi thành công, `RELEASED` khi thất bại. |

### Hiện tại: ví

| Mã | Quy tắc |
| --- | --- |
| BR-WAL-01 | Ví dùng VND, tách số dư khả dụng và số dư bị giữ. Trang ví chỉ dành cho `BUYER`. |
| BR-WAL-02 | Nạp 10.000–50.000.000 VND, số nguyên, qua VNPay, link có hạn 15 phút, có khoá idempotency. |
| BR-WAL-03 | Tiền chỉ vào ví sau khi xác thực chữ ký, đúng số tiền, và có mã giao dịch. Mỗi lần nạp chỉ cộng một lần. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-PAY-01 | Chưa có màn hình quản trị voucher, nên phải thêm trực tiếp vào cơ sở dữ liệu. Bảng `voucher` cũng tách biệt với `DiscountCode` trong API_LIST. |
| GAP-PAY-02 | Đơn VNPay quá hạn thanh toán mà không có kết quả cuối vẫn chờ đối soát, chưa có quy tắc tự huỷ để nhả tồn kho. |
| GAP-PAY-03 | Giao dịch nạp ví cũng chỉ có `PENDING`, `SUCCESS`, `FAILED`, không tự đóng khi quá hạn. |
| GAP-PAY-04 | Chưa có rút tiền hay hoàn tiền. Người bán không có ví. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-PAY-01 | Đã dự kiến | Hoàn tiền: tạo từ huỷ đơn hoặc yêu cầu của người mua. Quản trị viên duyệt hoặc từ chối có lý do. Khi duyệt thì gọi cổng thanh toán hoặc cộng ví. |
| FR-PAY-02 | Đã dự kiến | Rút tiền: chỉ từ số dư khả dụng, chờ quản trị viên duyệt. Bị từ chối thì trả lại số dư. |
| FR-PAY-03 | Đã dự kiến | Lịch sử ví có đủ các loại: `TOPUP`, `WITHDRAW`, `DEPOSIT_LOCK`, `DEPOSIT_REFUND`, `DEPOSIT_FORFEIT`, `ORDER_PAYMENT`, `ORDER_REFUND`, `SELLER_PAYOUT`. |
| FR-PAY-04 | Đã dự kiến | Chiến dịch và mã giảm giá do quản trị viên quản lý. Không xoá chiến dịch đã chạy, hoặc mã đã được dùng. |
| FR-PAY-05 | Đề xuất | Đơn VNPay quá hạn được truy vấn lần cuối rồi tự huỷ. Tiền về sau khi đã huỷ thì hoàn lại, không tạo đơn lại. |
| FR-PAY-06 | Đề xuất | Hạn mức rút tiền mỗi ngày, và phải xác thực OTP khi rút. |
| FR-PAY-07 | Đề xuất | Chốt rõ cách tính VAT cho hàng đấu giá với giảng viên hoặc người có chuyên môn, vì hiện đang áp 10% cho mọi lô. |

---

## 10. Vận chuyển

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-SHIP-01 | Đơn mới chỉ dùng GHN. GHTK chỉ còn để theo dõi đơn cũ. |
| BR-SHIP-02 | Báo giá hết hạn sau 5 phút và gắn với đúng phiên thanh toán, địa chỉ, gói hàng. Đổi địa chỉ phải báo giá lại. |
| BR-SHIP-03 | Địa chỉ phải chọn đúng tỉnh, quận, phường trong danh sách của GHN. |
| BR-SHIP-04 | Mọi lô phải có cân nặng, kích thước, và nằm ở kho lấy hàng đã cấu hình. Mỗi cạnh tối đa 200 cm. |
| BR-SHIP-05 | Mỗi đơn tối đa 50 kg và tạm tính tối đa 5.000.000 VND. |
| BR-SHIP-06 | Sau khi thanh toán, hệ thống xếp hàng tạo vận đơn GHN và thử lại định kỳ mỗi 30 giây. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-SHIP-01 | **Đơn giá trị cao bị chặn.** GHN từ chối đơn có tạm tính trên 5.000.000 VND, và thanh toán bắt buộc có báo giá GHN, nên các đơn này chưa thanh toán được. |
| GAP-SHIP-02 | **Không có đường nhập cân nặng và kích thước.** Form và API tạo sản phẩm không có các trường này. Phải cập nhật trực tiếp trong cơ sở dữ liệu, nếu không GHN sẽ từ chối. |
| GAP-SHIP-03 | Một phiên thanh toán chỉ dùng một kho lấy hàng, nên không gộp được lô ở nhiều kho. |
| GAP-SHIP-04 | Chưa có webhook từ GHN để cập nhật trạng thái giao hàng về đơn. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-SHIP-01 | Đề xuất | Hàng trên giới hạn của GHN đi theo luồng giao hàng thủ công: người bán hoặc sàn tự sắp xếp, có phí cố định và theo dõi bằng tay. Đây là cách trực tiếp nhất để gỡ GAP-SHIP-01. |
| FR-SHIP-02 | Đề xuất | Hỗ trợ nhận tại kho, không tính phí giao hàng. |
| FR-SHIP-03 | Đã dự kiến | Vận đơn đi qua `PENDING`, `SHIPPED`, `IN_TRANSIT`, `DELIVERED`, `FAILED`, và đồng bộ với trạng thái đơn. |
| FR-SHIP-04 | Đã dự kiến | Webhook hãng vận chuyển xác thực chữ ký và idempotent theo mã vận đơn và mã sự kiện. |
| FR-SHIP-05 | Đề xuất | Mỗi người bán có kho và địa chỉ lấy hàng riêng. Thanh toán tách vận đơn theo kho. |

---

## 11. Đơn hàng và quyết toán

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-ORD-01 | Đơn lưu bản sao địa chỉ, sản phẩm, giá, voucher, cọc đã trừ và lịch sử trạng thái. |
| BR-ORD-02 | Mỗi phiên đấu giá chỉ quyết toán một lần (`auction_settlement` có khoá duy nhất theo phiên và sản phẩm). |
| BR-ORD-03 | Trạng thái đang được dùng: `PAYMENT_PENDING`, `PAID`, `FAILED`. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-ORD-01 | Module `order` chưa có controller, nên chưa có danh sách, chi tiết, huỷ đơn hay chuyển trạng thái. |
| GAP-ORD-02 | **Người bán không nhận được tiền:** chưa có quyết toán, phí sàn hay giao dịch `SELLER_PAYOUT`. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-ORD-01 | Đã dự kiến | Đơn đi theo `PAID` → `PROCESSING` → `SHIPPING` → `COMPLETED`, mọi chuyển đổi đều ghi lịch sử. |
| FR-ORD-02 | Đã dự kiến | Người mua chỉ thấy đơn của mình. Quản trị viên và hỗ trợ thấy tất cả. |
| FR-ORD-03 | Đã dự kiến | Huỷ đơn nhả tồn kho, tự tạo hoàn tiền nếu đã trả tiền, và idempotent. |
| FR-ORD-04 | Đã dự kiến | Người mua xác nhận đã nhận hàng thì đơn `COMPLETED` và tiền được giải ngân cho người bán. |
| FR-ORD-05 | Đã dự kiến | Quyết toán lưu số tiền gộp, phí sàn, số tiền thực nhận và trạng thái. Đơn hoàn tất có hoá đơn tải về. |
| FR-ORD-06 | Đề xuất | Tự xác nhận đã nhận hàng sau 7 ngày kể từ `DELIVERED` nếu người mua không phản hồi hoặc khiếu nại. |
| FR-ORD-07 | Đề xuất | Tiền được giữ tới khi đơn hoàn tất. Phí sàn là một tỉ lệ trên giá búa, do nhóm chốt. |
| FR-ORD-08 | Đề xuất | Người mua khiếu nại trong thời hạn trên sẽ tạm dừng giải ngân cho đến khi quản trị viên quyết định. |

---

## 12. Khám phá và theo dõi

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-DISC-01 | Trending chỉ gồm phiên `ACTIVE`, tối đa 12 lô. Điểm = 40% lượt đặt giá + 30% lượt xem + 20% lượt theo dõi + 10% mức tăng gần đây. |
| BR-DISC-02 | Trending đếm trong 7 ngày gần nhất. Mức tăng gần đây so sánh 24 giờ qua với 24 giờ trước đó. |
| BR-DISC-03 | Một người xem cùng một phiên trong 30 phút chỉ tính một lượt. |
| BR-DISC-04 | "Sắp kết thúc" là phiên còn dưới 1 giờ. |
| BR-WATCH-01 | Mỗi người theo dõi một phiên một lần. Không theo dõi được phiên `DRAFT`, `PENDING_REVIEW` hoặc `REJECTED`. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-NOTI-01 | Đã dự kiến | Thông báo gồm: `OUTBID`, `AUCTION_WON`, `AUCTION_ENDING`, `PAYMENT_DEADLINE`, `ORDER_STATUS`, `RESTOCK`, `REFUND`, `SHIPMENT`. |
| FR-NOTI-02 | Đề xuất | Người theo dõi nhận thông báo khi phiên sắp mở và sắp kết thúc, có thể tắt theo từng loại. |
| FR-DISC-01 | Đề xuất | Hiển thị công khai kết quả phiên đã kết thúc, ẩn danh người thắng. |

---

## 13. Đánh giá và uy tín

### Hiện tại

Chưa xây dựng. Module `review` chưa có controller. Cột `rating` của người dùng chỉ có giá trị mặc định 0.

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-REV-01 | Đã dự kiến | Chỉ đánh giá sau khi đơn hoàn tất. Mỗi bên đánh giá một lần cho mỗi đơn. |
| FR-REV-02 | Đã dự kiến | Lưu điểm trung bình và số lượt đánh giá. Quản trị viên gỡ được đánh giá vi phạm và điểm được tính lại. |
| FR-REV-03 | Đề xuất | Người bỏ thanh toán nhiều lần bị đánh dấu, và bị khoá đặt giá sau 3 lần. |
| FR-REV-04 | Đã chốt | Người mua đánh giá từng sản phẩm mà người bán đăng bán, cả `AUCTION` lẫn `MARKET`, và chỉ sau khi đã nhận hàng (đơn `COMPLETED`). |
| FR-REV-05 | Đề xuất | Mỗi dòng sản phẩm trong đơn được đánh giá một lần, gồm 1–5 sao và nhận xét tuỳ chọn. Trang sản phẩm hiện điểm trung bình và số lượt đánh giá; điểm của người bán tính từ đánh giá các sản phẩm của họ. |

---

## 14. Quản trị

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-ADM-01 | Vai trò `STAFF` và `ADMIN` cùng các quyền được gán theo bảng trong [SRS](srs-nexus-ecommerce-auction-v1.md), thêm `AUCTION.REVIEW`, `AUCTION.APPROVE`, `AUCTION.REJECT` cho cả hai. |
| BR-ADM-02 | Tài khoản Staff chỉ do Admin tạo (`POST /user/create`, quyền `USER.CREATE`), đăng nhập được ngay, không cần OTP. Client không chọn được vai trò khác. |
| BR-ADM-03 | Sau đăng nhập, Staff vào `/staff/home`, Admin vào `/admin/dashboard`. Tài khoản nhiều vai trò ưu tiên theo thứ tự Admin, Staff, Seller, Buyer. Mở khu vực của vai trò khác thì được chuyển về trang của mình. |
| BR-ADM-04 | `/api/v1/staff/**` dành cho `STAFF` và `ADMIN`; `/api/v1/admin/**` chỉ dành cho `ADMIN`. Vai trò khác nhận 403. |
| BR-ADM-05 | Tài khoản chỉ có `STAFF` nhận 403 ở giỏ hàng, thanh toán, đặt giá, đấu giá tự động, đặt cọc, ví, theo dõi, và tạo, sửa, huỷ phiên. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-ADM-01 | Phần lớn mã quyền mới chỉ nằm trong dữ liệu. Backend mới kiểm tra `USER.CREATE` và ba quyền kiểm duyệt; hai mã kiểu cũ và kiểu SRS đang cùng tồn tại, `BUYER` và `SELLER` vẫn dùng mã cũ. |
| GAP-ADM-02 | `GET /bids/next-minimum`, `/bids/me`, `/bids/me/summary` vẫn trả 200 cho Staff. Nhóm cần chốt có chặn không. |
| GAP-ADM-03 | API mới ngoài `STAFF_BLOCKED_ENDPOINTS` mặc định mở cho Staff, nên khi thêm API cho người mua phải thêm vào danh sách này. |
| GAP-ADM-04 | SRS cấp quyền sản phẩm và huỷ phiên cho `ADMIN`, nhưng Admin vẫn nhận 403 ở các API sản phẩm và không huỷ được phiên của người khác. SRS không cấp `AUCTION.BID` cho Admin, nhưng Admin vẫn qua lớp bảo mật của API đặt giá. |
| GAP-ADM-05 | Staff được cấp quyền xem vận chuyển, nhưng API hiện có gắn với thanh toán của người mua nên vẫn trả 403. |
| GAP-ADM-06 | Chưa có API xoá người dùng, quản lý vai trò, cấu hình hệ thống và buộc huỷ phiên. Khi làm phải gắn đúng quyền. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-ADM-01 | Đã dự kiến | Quản lý người dùng, vai trò, quyền, danh mục, kho, chiến dịch và mã giảm giá. |
| FR-ADM-02 | Đã dự kiến | Duyệt hoàn tiền và rút tiền. |
| FR-ADM-03 | Đề xuất | Thao tác tiền bạc và huỷ phiên của quản trị viên phải có lý do và lưu nhật ký không sửa được. |
| FR-ADM-04 | Đề xuất | Trang tổng quan các ca lỗi: hoàn cọc lỗi, vận đơn lỗi, giao dịch VNPay kẹt. |

---

## 15. Quy tắc chung

### Hiện tại

| Mã | Quy tắc |
| --- | --- |
| BR-GEN-01 | Tiền tệ trong thanh toán và ví là VND. |
| BR-GEN-02 | Khoá bí mật của VNPay, GHN và các dịch vụ khác không được nằm trong frontend hay file được commit. |
| BR-GEN-03 | Các thao tác tiền, giá và tồn kho chạy trong giao dịch, có khoá dòng dữ liệu. |

| Mã | Điểm thiếu hoặc lệch |
| --- | --- |
| GAP-GEN-01 | Trang khách đưa ra các tuyên bố hư cấu (escrow Thụy Sĩ, kho freeport, bảo hiểm Tier-1...) như sự thật, không ghi là nội dung minh hoạ. Xem [PRODUCT.md](../PRODUCT.md). |
| GAP-GEN-02 | API_LIST ghi nhận giao diện đấu giá từng hiển thị USD trong khi thanh toán dùng VND. Cần kiểm tra lại toàn bộ màn hình. |

### Tương lai

| Mã | Nguồn | Quy tắc |
| --- | --- | --- |
| FR-GEN-01 | Đề xuất | Chuyển giao diện sang tiếng Việt qua cơ chế i18n, thay vì sửa chuỗi trực tiếp trong từng trang. |
| FR-GEN-02 | Đề xuất | Hiển thị một đơn vị tiền tệ duy nhất là VND trên mọi màn hình. |
| FR-GEN-03 | Đề xuất | Nội dung tin cậy (bảo hiểm, giám định, đối tác) chỉ được đưa lên khi có bằng chứng thật. Trong bản demo phải ghi rõ là minh hoạ. |
| FR-GEN-04 | Đề xuất | Nếu đưa vào vận hành thật, phải rà soát pháp lý về đấu giá, thuế và bảo vệ dữ liệu trước khi nhận tiền thật. |

---

## Việc nhóm cần chốt

1. Cách xử lý đơn trên 5.000.000 VND: giao hàng thủ công (FR-SHIP-01) hay giới hạn giá trị lô.
2. Cọc của người xếp thứ 2 trở đi (FR-CLOSE-04): hiện cọc của họ được hoàn ngay khi chốt phiên (BR-CLOSE-03), nên họ bỏ thanh toán thì không mất gì. Nếu muốn họ cũng mất cọc thì phải giữ cọc lâu hơn, hoặc bắt họ cọc lại khi nhận lô.
3. Tỉ lệ phí sàn và cách chia tiền cọc bị tịch thu (FR-ORD-07, FR-CLOSE-05).
4. Tài khoản `SELLER` có được mua và đặt giá không (GAP-DEP-01).
5. Người bán có cần được duyệt không (FR-AUTH-04).
6. Lượt đặt giá thường bằng hoặc cao hơn giá mua ngay có được tính là mua ngay không (FR-AUC-03).
7. Sản phẩm `MARKET` có cần Staff duyệt như phiên đấu giá không, và có tính phí sàn khác không (FR-PROD-07).
8. Có chặn Staff ở 3 API xem lượt đặt giá không (GAP-ADM-02).
9. Admin có cần dùng hàng chờ kiểm duyệt trên giao diện không (GAP-REVW-04).
10. Cách chia việc cho Staff và thời hạn tự trả phiên về hàng chờ (FR-REVW-01, FR-REVW-02).
