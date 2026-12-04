# Luna Cyana: Đặc tả nghiệp vụ tổng hợp v0.8

Nov 21, 2026 · @Huy

## 0. Kiểm soát phiên bản

Bản v0.8 (21/11/2026) hợp nhất v0.6 (07/11) và v0.7 (11/11) cùng các quyết định đến ngày 21/11, và thay thế hoàn toàn hai bản đó. Tên hệ thống trong tài liệu này là **Luna Cyana** (trước đây là Akatsuki, và Nexus trong tư liệu kỹ thuật cũ).

| Phiên bản | Ngày | Phạm vi |
| --- | --- | --- |
| v0.2 – v0.3 | 02/11/2026 | Đặc tả tổng thể ban đầu: use case, state machine, acceptance criteria |
| v0.4 | 03/11/2026 | Xác nhận đơn 30 phút, VNPAY giữ hàng 15 phút, ghi nhận hoàn tiền demo |
| v0.5 | 05/11/2026 | Hai kênh bán, ký gửi Online/Premium, cọc và giá đấu, các quy tắc P0 |
| v0.6 | 07/11/2026 | 5 nhóm Staff, phân quyền 3 lớp, hàng đợi task, kho Premium |
| v0.7 | 11/11/2026 | Hợp nhất; 15 danh mục; bỏ Dual Approval; REVIEW nhận nhiều task; 54 mã BR cộng 15 mã bổ sung |
| **v0.8** | **21/11/2026** | **Chốt các điểm còn mở của v0.7, thêm giỏ hàng, Auto-bid, hủy phiên theo ngưỡng, luồng Premium do Operations xác nhận hàng, sổ điểm uy tín và đổi tên hệ thống** |
| v0.8.1 | 23/11/2026 | Brand bắt buộc: Seller chọn 1 trong 5 lựa chọn của danh mục hoặc "Khác", không nhập tự do (mục 3.2, BR-INV-07) |
| v0.8.2 | 25/11/2026 | Mua trên sàn thêm thanh toán bằng **Ví Luna Cyana** bên cạnh VNPAY và COD; Buyer tự hủy được đơn VNPAY đang chờ thanh toán để trả hàng về kho ngay (mục 4.1, 4.2, 4.4, BR-CART-01, BR-INV-09) |
| v0.8.3 | 25/11/2026 | Buyer bấm **Đã nhận được hàng** để hoàn tất đơn sớm (cả Mua trên sàn và đấu giá): mất quyền Return, payout và +2 điểm xét ngay; không bấm thì hết 7 ngày tự hoàn tất như cũ, đơn đấu giá cũng tự hoàn tất (mục 7.2, 7.6, 8.1, D07, D08, bảng trạng thái; BR-RET-01, BR-FIN-01, BR-FIN-02, BR-REP-01) |

| Thuộc tính | Giá trị |
| --- | --- |
| Dự án | Luna Cyana Marketplace |
| Nền tảng | React + Vite + Tailwind CSS / Spring Boot / PostgreSQL |
| Hai kênh | Mua trên sàn (bán giá cố định) và Đấu giá theo thời gian (Online, Premium) |
| Thanh toán và vận chuyển MVP | VNPAY Sandbox, Ví Luna Cyana, COD, GHN demo |
| Hệ thống BR | Một danh sách hợp nhất ở mục 11, thay cho 54 mã gốc cộng 15 mã bổ sung |

### Quy ước nhãn hiệu lực

- **\[CHỐT\]:** đã được BA/PO xác nhận, dùng làm căn cứ chức năng, kiểm thử và validation.
- **\[ĐỀ XUẤT\]:** khuyến nghị của BA, chưa phải yêu cầu bắt buộc.
- **\[CẦN CHỐT\]:** đang chờ quyết định, không được tự cài đặt.
- **\[NGOÀI MVP\]:** chưa làm trong giai đoạn này, không có nghĩa là bỏ hẳn.

Các mục đã chốt trong v0.8 không được đưa lại vào danh sách "cần chốt". Tài liệu cho biết nghiệp vụ đã thống nhất, không đồng nghĩa mọi tính năng đã có trong mã nguồn; mục 14 liệt kê phần cần làm hoặc sửa.

### Đổi tên hệ thống

- Mọi nội dung hiển thị cho người dùng (giao diện, email, thông báo, tài liệu) dùng tên **Luna Cyana**.
- Tên kỹ thuật hiện có (package, tên bảng, đường dẫn API) giữ nguyên cho tới khi có quyết định đổi riêng, để không làm hỏng dữ liệu và migration.

## 1. Điểm thay đổi v0.8 so với v0.7

V0.8 chốt 24 nhóm quyết định. Ba thay đổi lớn nhất là Auto-bid được giữ lại (v0.7 loại bỏ), giỏ hàng nhiều Seller (v0.7 để ngoài MVP) và luồng Premium do Operations chụp ảnh xác nhận hàng (v0.7 giao cho Auction).

| # | Nhóm | Quyết định v0.8 | Thay cho (v0.7) | Mục |
| --- | --- | --- | --- | --- |
| 1 | Tên hệ thống | Luna Cyana | Akatsuki | 0 |
| 2 | Auto-bid | Có làm. Người mua nhập mức trần, hệ thống chỉ đặt cao hơn đối thủ đúng một bước; chạy song song Manual Bid | "Không làm Proxy/Auto Bid" | 6 |
| 3 | Mua ngay (đấu giá) | Hiện suốt phiên, giá Mua ngay phải cao hơn Reserve, chốt phiên ngay, Winner trả trong 24 giờ | Chỉ có BR-BID-03 một dòng | 6 |
| 4 | Tên nút bán giá cố định | "Mua trên sàn"; "Mua ngay" chỉ dành cho đấu giá | Cùng dùng "Mua ngay" | 4 |
| 5 | Giỏ hàng | Nhiều sản phẩm, nhiều Seller; thanh toán tách đơn theo Seller | OPEN-18 chưa chốt; mỗi đơn một sản phẩm | 4 |
| 6 | Cọc | 10% Starting, làm tròn lên 10.000đ, bỏ sàn 5 triệu; Starting tối thiểu 100.000đ | Làm tròn triệu, sàn 5 triệu, hướng làm tròn chưa chốt | 6 |
| 7 | Hủy phiên đấu giá | Reserve dưới 50 triệu: Auction Staff tự quyết; từ 50 triệu: gửi Admin duyệt; hoàn 100% cọc | Luồng duyệt hủy chưa định nghĩa | 6 |
| 8 | Winner bùng | Tịch thu 100% cọc chia 70/30, không kiểm tra thông đồng; tái đấu giá miễn phí một lần sau khi Staff hỏi Seller | OPEN-12, OPEN-13 | 6 |
| 9 | Biểu phí ký gửi | Số tiền cố định theo 3 tier; phí đã gồm thuế (nếu có) | OPEN-01 | 5 |
| 10 | Hoàn phí ký gửi | Seller không tái đấu giá sau UNSOLD hoặc Winner bùng thì được hoàn, chỉ một lần | Chưa có | 5 |
| 11 | Premium rút | Hàng chưa tới kho: hoàn 100%; đã tới kho: hoàn 80%; sau lên lịch: không tự rút | OPEN-02 | 5 |
| 12 | Luồng Premium | Operations nhận hàng, chụp ảnh xác nhận, tick checklist; Auction kiểm tra trong 1 ngày làm việc rồi xếp lịch. Bỏ bước ảnh chuyên nghiệp riêng | Auction chụp ảnh và viết mô tả chuyên nghiệp | 5 |
| 13 | Sai khác khi tới kho | Checklist 4 mục; Auction quyết định 1 trong 3 hướng (điều chỉnh, rút, từ chối); nghi hàng giả trừ 30 điểm | OPEN-03 | 5 |
| 14 | Xác nhận đơn trên sàn | Tự xác nhận sau 1 giờ; Seller hủy miễn phạt đến 24 giờ, trừ 10 điểm từ giờ 24 đến 48, hết quyền hủy sau 48 giờ; lý do hủy không bắt buộc | Tự xác nhận sau 30 phút; OPEN-07 | 4 |
| 15 | Giao chậm | Chỉ phạt khi Seller chưa tạo vận đơn (cảnh báo 48 giờ, trừ 20 điểm ở 72 giờ); GHN chậm sau 4 ngày thì Staff xử lý, không phạt Seller | BR-SHIP-01 không phân biệt | 4 |
| 16 | Phí mua trên sàn | 6% x giá hàng (không gồm ship) + 3.000đ mỗi đơn, Seller trả; trả một phần hoàn 6% phần trả, giữ 3.000đ; hủy hoặc hoàn cả đơn thì phí bằng 0 | OPEN-04 | 4 |
| 17 | Hoa hồng đấu giá | 6% giá chốt; Return thành công thì hoàn 100% hoa hồng, phí ký gửi không hoàn | OPEN-05 | 7 |
| 18 | Return/Refund | Seller chịu phí ship hoàn; Buyer có 7 ngày gửi trả; không hoàn tiền một phần; hư hỏng do vận chuyển do GHN chịu (khai giá bắt buộc, ảnh đóng gói, video mở hộp) | OPEN-10 | 7 |
| 19 | COD | Tiền về nền tảng, Finance đối soát theo vận đơn; Buyer từ chối nhận bị trừ 10 điểm | OPEN-11 | 4 |
| 20 | Điểm uy tín | Trần 100, sàn 0; dưới 20 tự khóa; +2 sau 7 ngày không Return, tối đa 10 điểm mỗi ngày; kháng nghị 7 ngày | OPEN-13 | 8 |
| 21 | Sửa sản phẩm | Giá sửa tự do; tồn kho tự trừ và cộng lại; nội dung đi qua REVIEW; hàng ký gửi khóa khi có yêu cầu dịch vụ | OPEN-14 | 3 |
| 22 | Hàng đợi task | Nhóm ngoài REVIEW không có lease, 24 giờ không thao tác thì báo Admin; xếp theo SLA gần nhất; tối đa 5 task đang giữ | OPEN-08, OPEN-09 | 3 |
| 23 | Ma trận quyền Staff | Admin chỉ xem, không sửa trên giao diện | Chưa định nghĩa | 9 |
| 24 | Ảnh, mô tả, khách | Bỏ TIFF; mô tả 25 đến 2.000 ký tự; Brand/Serial bắt buộc có ảnh; khách chưa đăng nhập không thấy danh sách bid; cập nhật gần thời gian thực trễ tối đa 3 giây | OPEN-15, 16, 17 | 3, 6 |

## 2. Tổng quan, vai trò và ranh giới MVP

Luna Cyana là sàn giao dịch sản phẩm đa ngành hàng (không chỉ cổ vật hay nghệ thuật) với hai kênh kinh doanh độc lập. MVP (Minimum Viable Product) là phạm vi tối thiểu đủ dùng để chạy thử và ra mắt; "ngoài MVP" nghĩa là để lại làm sau.

1. **Mua trên sàn (bán giá cố định):** Seller lưu sản phẩm ở Kho bán trực tiếp, REVIEW kiểm duyệt, Seller niêm yết giá cố định. Buyer bỏ sản phẩm vào giỏ, thanh toán bằng VNPAY Sandbox, Ví Luna Cyana hoặc COD GHN.
2. **Đấu giá theo thời gian:** Seller đưa sản phẩm vào Kho ký gửi và được REVIEW duyệt, rồi đăng ký dịch vụ **Online** (Seller giữ hàng) hoặc **Premium** (gửi hàng vào kho Luna Cyana). Auction thẩm định, đề xuất giá và phí; Seller xác nhận và trả phí; Auction lập phiên; Buyer đặt cọc rồi bid bằng Manual Bid hoặc Auto-bid.

Không được đánh đồng: sản phẩm trong kho Seller, yêu cầu dịch vụ ký gửi, đơn gửi kho Premium, hàng vật lý tại kho, phiên đấu giá, đơn hàng và thanh toán. Một sản phẩm đã được duyệt vào Kho ký gửi chưa phải hàng vật lý của Luna Cyana và chưa thể tự lên lịch phiên.

### Vai trò và trách nhiệm

| Vai trò | Nghiệp vụ chính | Hạn chế |
| --- | --- | --- |
| Guest | Xem trang chủ, khám phá, sản phẩm và chi tiết phiên công khai | Không giao dịch; không xem danh sách bid |
| Buyer | Mua trên sàn, giỏ hàng, VNPAY/Ví Luna Cyana/COD, nạp cọc đấu giá, Manual Bid, Auto-bid, Mua ngay, theo dõi đơn, Return | Không bid trên phiên của chính mình |
| Seller | Quản lý hai kho, thêm/sửa/xóa sản phẩm, bán trên sàn, ký gửi Online/Premium, theo dõi đơn và yêu cầu | Không tự duyệt sản phẩm, không tự chuyển hàng giữa kho, không tự lên lịch phiên |
| REVIEW | Kiểm duyệt hồ sơ thêm mới và chỉnh sửa, gửi feedback | Không định giá, không quyết giá thay Seller |
| AUCTION | Tiếp nhận dịch vụ ký gửi, nhập khoảng giá thị trường, đề xuất giá và phí, kiểm tra hàng Premium, lên lịch, theo dõi phiên, hủy phiên theo ngưỡng | Không xác nhận nhập kho vật lý, không giải ngân; trang theo dõi chỉ đọc |
| OPERATIONS | Nhận hàng Premium, chụp ảnh xác nhận, tick checklist, xuất hàng bàn giao GHN, nhận hàng hoàn Premium | Không duyệt giá, phí hay payout; không kết luận sai khác |
| SUPPORT | Nhận và xử lý ticket, đặc biệt Return/Refund, phân loại hư hỏng do vận chuyển, hồ sơ bồi thường GHN, đề xuất kháng nghị điểm uy tín | Không tự chuyển tiền hay giải ngân |
| FINANCE | Đối soát thu/hoàn phí, COD, cọc, refund demo, payout một người | Không duyệt sản phẩm, không quyết định giá phiên |
| ADMIN | Cấp quyền, giám sát, giao lại task, duyệt hủy phiên giá cao, duyệt kháng nghị, mở khóa tài khoản, chỉnh điểm uy tín | Không thay thế người nhận chính bằng cơ chế claim của Staff; không sửa ma trận quyền trên giao diện |

- Nhóm vai trò ứng dụng: `BUYER`, `SELLER`, `STAFF`, `ADMIN`; `STAFF` có 5 nhóm chuyên môn (SUPPORT, REVIEW, AUCTION, OPERATIONS, FINANCE).
- Mỗi tài khoản chỉ có đúng một vai trò: Buyer và Seller là hai tài khoản riêng.
- STAFF và ADMIN do hệ thống cấp sẵn; BUYER và SELLER tự đăng ký, xác minh email OTP một lần.
- Đăng nhập phải điều hướng ngay vào khu vực đúng vai trò, dù trang đích còn đang phát triển; không chuyển về Guest. Kiểm tra hồ sơ đầy đủ (liên hệ, địa chỉ, thông tin cơ bản) thay cho eKYC tự động.
- Kiểm tra quyền phải xảy ra ở **backend**, gồm phạm vi và hành động, không chỉ ẩn nút trên giao diện.

### 15 danh mục duy nhất

| STT | Danh mục | STT | Danh mục |
| --- | --- | --- | --- |
| 1 | Đồng hồ | 9 | Tranh nghệ thuật |
| 2 | Túi xách hàng hiệu | 10 | Máy ảnh và ống kính |
| 3 | Trang sức và đá quý | 11 | Nhạc cụ |
| 4 | Sneakers | 12 | Điện thoại |
| 5 | Trading Card | 13 | Laptop |
| 6 | Figure và mô hình | 14 | Nước hoa cao cấp |
| 7 | LEGO sưu tập | 15 | Mô hình xe |
| 8 | Đồ cổ |  |  |

Danh mục cũ không còn là danh mục kinh doanh. Migration phải giữ các sản phẩm hiện có, ánh xạ dữ liệu cũ có audit, không tự reset, drop hay truncate.

### Ranh giới MVP

**Có làm:** VNPAY Sandbox và ghi nhận refund demo; COD qua GHN demo; giỏ hàng nhiều Seller; Manual Bid, Auto-bid và cọc khóa; Mua ngay trong đấu giá; hàng đợi task chung theo nhóm, có audit; giao diện Seller hai kho; 5 nhóm Staff; phiên bản sản phẩm khi chỉnh sửa; Return/Refund và payout sau thời gian giữ tiền; sổ điểm uy tín.

**Không làm:** eKYC tự động; escrow; duyệt kép Finance; module chứng thư hay nguồn gốc riêng; bước kiểm tra trước dịch vụ kiểu Preliminary Valuation; tự động đấu giá lại; tự cấp vị trí hàng Premium trong kho; hoàn tiền ngân hàng thật; mô phỏng bid hoặc can thiệp trực tiếp phiên (tạm dừng, đình chỉ, rút bid, đình chỉ bidder) trên giao diện Staff.

**Ngoài MVP, để làm sau:** voucher; sửa ma trận quyền Staff trên giao diện; thưởng Staff theo kết quả; đòi bồi thường GHN thật (MVP chỉ ghi nhận trạng thái); tách VAT và xuất hóa đơn; cơ chế chống thông đồng tự động.

## 3. Seller, kho, REVIEW, sửa sản phẩm và hàng đợi task

Mọi sản phẩm phải được REVIEW duyệt trước khi bán hoặc ký gửi. Seller có hai kho logic tách biệt, không chuyển kho nhanh. Giá và số lượng của hàng bán trên sàn sửa được không cần duyệt; nội dung sửa phải qua REVIEW.

### 3.1 Hai kho logic của Seller

| Tiêu chí | Kho bán trực tiếp | Kho ký gửi đấu giá |
| --- | --- | --- |
| Mục đích | Niêm yết bán giá cố định (Mua trên sàn) | Nguồn sản phẩm để gửi yêu cầu dịch vụ đấu giá |
| Kiểm duyệt | REVIEW kiểm tra nội dung, hình, tên, mô tả | REVIEW kiểm tra thông tin, danh mục, số lượng, Serial, tình trạng so với ảnh |
| Mô tả | Bắt buộc, 25 đến 2.000 ký tự | Bắt buộc, 25 đến 2.000 ký tự |
| Tình trạng | Không bắt buộc | Bắt buộc, nhập bằng textarea tự do |
| Giá | Seller đặt | Không phải giá đấu giá; Auction đề xuất sau |
| Số lượng | Số nguyên dương; có Serial thì bằng 1 | Số nguyên dương; có Serial thì bằng 1 |
| Sau phê duyệt | Niêm yết và nhận đơn | Dùng để tạo yêu cầu Online hoặc Premium |
| Trạng thái hiển thị | Chờ duyệt, Đã duyệt, Đang bán, Đã bán | Chờ duyệt, Đã duyệt, Đang ký gửi, Đã bán |

Chuyển kênh kinh doanh phải tạo hồ sơ ở kho đích và được REVIEW duyệt lại. Seller được xem hồ sơ, gửi yêu cầu chỉnh sửa và xóa khi không còn ràng buộc giao dịch đang chạy.

### 3.2 Form thêm sản phẩm (dùng chung hai kho)

1. **Bước 1, Hình ảnh:** tải nhiều ảnh, có ảnh bìa. Định dạng JPEG, PNG, WebP; 3 đến 10 ảnh; tối đa 2 MB mỗi ảnh (bỏ TIFF vì trình duyệt không hiển thị được). Hover vào ảnh mới hiện "Xóa" và "Đặt làm ảnh bìa". Không có slot góc chụp, không có khu tải chứng thư riêng.
2. **Bước 2, Thông tin:** tên, danh mục (15), Brand bắt buộc (chọn trong danh sách của danh mục hoặc "Khác"), Serial tùy chọn, Mô tả bắt buộc, textarea "Tình trạng sản phẩm" ngay dưới Mô tả (bắt buộc với ký gửi).
3. **Bước 3, Giá và Số lượng:** giá bán (với bán trên sàn), số lượng nguyên. Có Serial thì tự khóa số lượng bằng 1 và thông báo một lần. Ký gửi không cần khai Starting hay Reserve ở bước này.

**Brand (Thương hiệu / Xuất xứ):** bắt buộc, chọn từ danh sách, không nhập tự do (cập nhật v0.8.1). Mỗi danh mục có 5 lựa chọn phổ biến do hệ thống quản lý; hàng không có hãng hoặc hãng ngoài danh sách thì chọn **"Khác"**. Đổi danh mục thì phải chọn lại Brand. Sản phẩm tạo trước khi có danh sách mà đã khai Brand tự do thì giữ nguyên được khi sửa các trường khác; sản phẩm chưa có Brand phải chọn khi sửa. Với danh mục không có "hãng" theo nghĩa thông thường, danh sách là dòng sản phẩm (LEGO), dòng gốm sứ (Đồ cổ) hoặc chất liệu (Tranh nghệ thuật).

| Danh mục | 5 lựa chọn (ngoài ra chọn "Khác") |
| --- | --- |
| Đồng hồ | Rolex, Patek Philippe, Audemars Piguet, Omega, Seiko |
| Túi xách hàng hiệu | Hermès, Chanel, Louis Vuitton, Dior, Gucci |
| Trang sức & đá quý | Cartier, Tiffany & Co., Van Cleef & Arpels, Bvlgari, PNJ |
| Sneakers | Nike, Jordan, Adidas, New Balance, Converse |
| Trading Card | Pokémon, Yu-Gi-Oh!, Magic: The Gathering, One Piece Card Game, Panini |
| Figure & mô hình | Bandai, Good Smile Company, Hot Toys, Kotobukiya, Pop Mart |
| LEGO sưu tầm | LEGO Star Wars, LEGO Technic, LEGO Icons, LEGO Ideas, LEGO Harry Potter |
| Đồ cổ | Gốm Chu Đậu, Gốm Bát Tràng, Gốm Biên Hòa, Sứ Cảnh Đức Trấn, Sứ Imari (Nhật Bản) |
| Tranh nghệ thuật | Sơn mài, Sơn dầu, Tranh lụa, Acrylic, Màu nước |
| Máy ảnh & ống kính | Canon, Sony, Nikon, Fujifilm, Leica |
| Nhạc cụ | Yamaha, Fender, Gibson, Roland, Taylor |
| Điện thoại | Apple, Samsung, Xiaomi, OPPO, Google |
| Laptop | Apple, Dell, Lenovo, ASUS, HP |
| Nước hoa cao cấp | Chanel, Dior, Tom Ford, Creed, Jo Malone London |
| Mô hình xe | AUTOart, Maisto, Bburago, MINICHAMPS, Tomica |

**Ảnh đối chiếu Brand và Serial:** "Khác" được xử lý như mọi lựa chọn trong danh sách. Vì Brand luôn bắt buộc, bộ ảnh sản phẩm luôn phải có ít nhất một ảnh chụp rõ nhãn hiệu (kể cả khi chọn "Khác"); khai Serial thì cần thêm ảnh thấy rõ số serial; REVIEW đối chiếu ảnh đó với thông tin đã khai. Không tạo khu vực hồ sơ chứng thư hay trạng thái duyệt chứng thư riêng.

Danh mục Mô hình xe chỉ nhận mô hình thu nhỏ, ghi rõ tỉ lệ; không nhận xe thật. Khối lượng đóng gói dùng gam (g), kích thước dùng cm. Kiện vượt 50.000 g hoặc 200 cm mỗi chiều không được báo phí hay tạo vận đơn GHN. Dữ liệu xe thật cũ được ngừng hiển thị; không đổi tên, giá, ảnh hay giảm khối lượng để biến thành mô hình.

### 3.3 Luồng REVIEW

| Bước | Hành vi | Quy tắc |
| --- | --- | --- |
| 1 | Seller nộp sản phẩm mới hoặc bản chỉnh sửa | Sản phẩm chưa duyệt không được bán hay gửi Auction |
| 2 | Hệ thống tạo task REVIEW | Hai loại: "Đơn duyệt mới" và "Đơn chỉnh sửa thông tin" |
| 3 | REVIEW nhận task | Nhận nguyên tử; lease 2 giờ tính từ lúc nhận thành công; SLA hồ sơ riêng |
| 4 | REVIEW xem Quick View và trang chi tiết | Checklist theo loại kho; không can thiệp giá bán trên sàn |
| 5 | REVIEW kết luận | "Phê duyệt" hoặc "Không đạt yêu cầu"; bắt buộc feedback khi không đạt |
| 6 | Seller sửa và gửi lại | Không giới hạn số lần, lưu lịch sử từng lượt |

Task "Không đạt" là đã xong ở phía REVIEW, không hiển thị như task còn mở chờ Seller. REVIEW nhận được nhiều task cùng lúc; mỗi task chỉ có một người nhận chính.

### 3.4 Sửa sản phẩm

| Trường hợp | Quy tắc |
| --- | --- |
| Giá hàng bán trên sàn | Sửa tự do, không cần duyệt. Áp dụng cho đơn mới; đơn đã đặt giữ giá lúc đặt (lưu bản sao giá) |
| Số lượng hàng bán trên sàn | Hệ thống tự trừ và cộng lại tồn kho (mục 4.4). Seller tăng thoải mái; giảm được nhưng không thấp hơn phần đang bị giữ (VNPAY 15 phút) hoặc đã đặt chưa giao |
| Nội dung (tên, mô tả, ảnh, danh mục, tình trạng) | Tạo revision, REVIEW duyệt lại. Bản cũ vẫn hiệu lực trong lúc chờ. Đơn đã đặt giữ bản nội dung lúc đặt để làm chứng cứ khi khiếu nại |
| Hàng ký gửi đã có yêu cầu dịch vụ đang chạy (thẩm định, đã đồng ý báo giá, đã xếp lịch, phiên đang diễn ra) | Khóa mọi chỉnh sửa. Muốn sửa phải rút yêu cầu rồi gửi lại; báo giá cũ mất hiệu lực |
| Phiên đang `ACTIVE` | Không sửa; không cập nhật hồi tố |
| Seller ở mức điểm hạn chế (20 đến 49) | Không đăng sản phẩm mới hay ký gửi mới, nhưng vẫn cập nhật được số lượng sản phẩm đã đăng để còn cách lấy lại điểm |

### 3.5 Hàng đợi task chung của Staff

- Mỗi task chỉ có **một người nhận chính** tại một thời điểm. Task đã có người nhận thì người khác chỉ đọc.
- Phạm vi xem gồm ba bộ lọc: **Chưa ai nhận**, **Của tôi**, **Của đồng nghiệp** (và **Tất cả**) theo quyền. "Công việc của tôi" tách khỏi trang nhận việc chung.
- **REVIEW:** nhận nhiều task, không giới hạn số lượng; lease 2 giờ bắt đầu sau khi nhận thành công; hết lease thì chặn nộp kết quả của người cũ, trả task về hàng đợi ngay trong cùng câu truy vấn (không chờ job chạy nền) và giữ nguyên thời điểm tạo và hạn SLA.
- **AUCTION, SUPPORT, FINANCE, OPERATIONS:** không có lease tự hết hạn. Task 24 giờ không có thao tác thì hệ thống báo Admin, Admin thu hồi hoặc giao lại. Mỗi người giữ tối đa **5 task**.
- Thứ tự hàng đợi: hạn SLA gần nhất lên trước; hạn bằng nhau thì task tạo sớm hơn lên trước.
- SUPPORT có queue và claim `SUPPORT_REQUEST` riêng. Yêu cầu ký gửi của AUCTION có SLA 2 ngày, độc lập với trạng thái người nhận; trang AUCTION hiển thị "Hoạt động đang thực hiện" thay cho đồng hồ lease.
- Staff bị khóa hoặc đổi nhóm làm mất quyền thì task đang giữ bị thu hồi **ngay**, không chờ hết lease. Admin giao, giao lại và thu hồi task có audit, không dùng nút Claim như Staff.

## 4. Mua trên sàn (bán giá cố định)

Buyer mua qua giỏ hàng, mỗi Seller tạo một đơn riêng; Seller có 1 giờ để xác nhận, sau đó đơn tự xác nhận; Seller phải tạo vận đơn GHN trong 48 giờ. Nút mua của kênh này tên là **"Mua trên sàn"** ("Mua ngay" chỉ dành cho đấu giá).

### 4.1 Giỏ hàng và đơn

- Buyer có hai cách: bấm **Mua trên sàn** để đặt ngay một sản phẩm, hoặc **Thêm vào giỏ** để gom nhiều sản phẩm, kể cả của nhiều Seller.
- Khi thanh toán, hệ thống **tách thành từng đơn theo Seller**. Mỗi đơn độc lập: xác nhận, giao hàng, hủy, trả hàng, giải ngân, phí 6% + 3.000đ riêng.
- VNPAY: thanh toán một lần cho cả giỏ, nhưng ghi nhận và hoàn tiền theo từng đơn. COD: mỗi đơn do GHN giao riêng nên thu tiền riêng.
- **Ví Luna Cyana (v0.8.2):** trừ số dư ví ngay khi đặt, mỗi đơn một bút toán trừ ví; đơn sang chờ Seller xác nhận như VNPAY đã thanh toán, không giữ hàng 15 phút. Số dư không đủ thì không đặt được (không giữ hàng, không trừ ví). Hủy đơn thì hoàn 100% tiền đơn đó về ví. Ví là cách trả nhanh không cần đăng nhập VNPAY mỗi lần: Buyer nạp ví bằng VNPAY rồi mua bằng số dư. Hệ thống không lưu thông tin thẻ hay tài khoản VNPAY.
- Order và Payment lưu trạng thái riêng. Không đánh dấu PAID cho đơn COD chỉ vì Seller hoặc hệ thống đã xác nhận đơn.
- Voucher là ngoài MVP; phí tính trên giá hàng.

### 4.2 Luồng từ đặt đến giải ngân

| Bước | Actor | Quy trình và guard |
| --- | --- | --- |
| D01 | Seller | Sản phẩm ở Kho bán trực tiếp đã được REVIEW duyệt, đã đặt giá và số lượng hợp lệ |
| D02 | Buyer | Chọn sản phẩm và số lượng, vào giỏ hoặc Mua trên sàn; hệ thống kiểm tồn kho và hồ sơ đủ điều kiện |
| D03 | Buyer, Payment | Chọn VNPAY Sandbox (trả trước), Ví Luna Cyana (trừ số dư ngay) hoặc COD GHN; VNPAY giữ hàng 15 phút. Buyer tự hủy được đơn VNPAY đang chờ thanh toán (vd. để đổi sang COD hoặc ví): hàng trả về kho ngay; đơn đặt từ giỏ thì hủy cả lần thanh toán giỏ |
| D04 | Payment | Callback VNPAY xử lý idempotent; thử lại trong 15 phút không gia hạn |
| D05 | Seller, hệ thống | Seller có **1 giờ** xác nhận hoặc từ chối; quá 1 giờ đơn tự xác nhận (xem 4.3) |
| D06 | Seller | Tạo vận đơn GHN trong 48 giờ kể từ lúc Buyer đặt. Tạo vận đơn chưa phải GHN đã nhận hàng |
| D07 | GHN | `DELIVERED` là mốc bắt đầu cửa sổ Return/Refund 7 ngày; Buyer bấm **Đã nhận được hàng** thì cửa sổ đóng ngay (v0.8.3) |
| D08 | FINANCE | Giữ tiền 7 ngày, hoặc đến khi Buyer xác nhận đã nhận hàng nếu sớm hơn (v0.8.3); không còn Return hay tranh chấp mở, đã đối soát COD thì mới giải ngân |

"GHN đã quét" trong tài liệu này có nghĩa là **GHN đã đến lấy và nhận hàng thành công**.

### 4.3 Xác nhận và hủy đơn của Seller (theo thời gian kể từ lúc Buyer đặt)

| Mốc | Seller làm được gì | Hệ quả |
| --- | --- | --- |
| 0 đến 1 giờ | Xác nhận hoặc từ chối | Từ chối: hoàn 100% cho Buyer, không trừ điểm |
| 1 giờ, chưa thao tác | Đơn tự xác nhận, coi như Seller đã nhận đơn | Không phạt. COD: chỉ là xác nhận đơn, chưa thu tiền |
| 1 giờ đến 24 giờ | Seller vẫn hủy được nếu GHN chưa nhận hàng | Hoàn 100%, **không trừ điểm** |
| 24 đến 48 giờ | Seller hủy được nếu GHN chưa nhận hàng | Hoàn 100%, **trừ 10 điểm**, trừ khi bất khả kháng đã được Staff xác minh |
| Sau 48 giờ | Hết quyền hủy kiểu từ chối; chỉ còn nghĩa vụ giao | Chưa có vận đơn: cảnh báo Seller |
| Sau 72 giờ, chưa có vận đơn | Hệ thống hủy đơn | Hoàn 100% cho Buyer, **trừ 20 điểm** (lỗi Seller) |
| Đã tạo vận đơn đúng hạn, GHN chưa nhận sau 4 ngày | Staff xử lý riêng (hủy hoặc đổi đơn vị, hoàn tiền Buyer) | **Không phạt Seller** (lỗi GHN) |
| GHN đã nhận hàng | Seller không hủy được | Buyer muốn trả thì đi luồng Return/Refund |

- Lý do khi Seller từ chối hoặc hủy **không bắt buộc**. Seller không ghi lý do thì mặc định bị trừ điểm theo mốc thời gian; muốn được miễn trừ vì bất khả kháng thì phải ghi lý do và Staff xác minh.
- Buyer chỉ gửi được yêu cầu hủy khi GHN chưa nhận hàng; Seller chấp thuận thì đơn hủy, hoàn 100% tiền trả trước, không phạt điểm hai bên.
- Nếu Seller đã tạo vận đơn nhưng GHN chưa nhận thì phải hủy vận đơn trước rồi mới hủy đơn và hoàn tiền.
- Phạt giao chậm chỉ áp dụng khi **Seller chưa tạo vận đơn**. Seller đã tạo vận đơn đúng hạn mà GHN không tới lấy là lỗi GHN, không trừ điểm Seller.

### 4.4 Tồn kho

- **VNPAY:** giữ số lượng 15 phút lúc thanh toán; thành công thì trừ hẳn; hết 15 phút chưa trả thì tự trả lại. Retry trong 15 phút vẫn được dù tồn hiển thị bằng 0; callback thành công muộn sau hết hạn phải vào trạng thái chờ xác minh, không nhả hàng mù.
- **COD và Ví Luna Cyana:** trừ ngay khi Buyer đặt đơn.
- Hết hàng vì chính Buyer đang có đơn VNPAY chờ thanh toán giữ sản phẩm đó: báo rõ cho Buyer (mã đơn, giờ hết giữ) để tiếp tục thanh toán hoặc hủy đơn chờ; Buyer khác chỉ thấy hết hàng.
- **Hủy đơn trước khi GHN nhận:** cộng lại số lượng đúng một lần (tránh cộng hai lần khi Buyer và Seller cùng hủy).
- **Return:** không tự cộng lại (hàng trả có thể hỏng); Seller tự cập nhật số lượng nếu muốn bán tiếp.

### 4.5 COD và đối soát

- Buyer trả tiền mặt cho GHN khi nhận hàng. GHN chuyển tiền thu hộ cho **nền tảng**, không chuyển thẳng cho Seller. Nền tảng giải ngân cho Seller theo quy tắc 7 ngày.
- Finance khớp từng khoản GHN chuyển với mã vận đơn. Khớp thì Payment chuyển sang `PAID`; không khớp thì giữ `UNPAID`.
- GHN chuyển chậm (quá 7 ngày): payout vẫn chờ, Finance theo dõi và nhắc GHN; nền tảng không ứng tiền trước.
- GHN chuyển thiếu hoặc khác số tiền: Finance ghi sự cố, giữ payout của đơn đó cho tới khi xử lý xong.
- Phí thu hộ COD của GHN nằm trong phí vận chuyển do Buyer trả, không trừ vào tiền hàng của Seller.
- Buyer từ chối nhận hàng COD: đơn hoàn về Seller, không có thanh toán; Buyer bị trừ 10 điểm uy tín; phí ship hoàn ghi thành khoản nợ của Buyer, trừ vào lần thanh toán sau; nếu Buyer không còn dùng sàn thì Seller chịu tạm.
- MVP: GHN là demo nên việc GHN chuyển tiền chỉ ghi nhận bằng bản ghi thủ công của Finance, chưa có tiền thật.

### 4.6 Phí mua trên sàn

- Phí = **6% x giá hàng + 3.000đ mỗi đơn**, Seller trả, trừ vào tiền giải ngân. Không tính phí vận chuyển vào cơ sở tính.
- Ví dụ: món 1.000.000đ, Buyer trả thêm ship 30.000đ. Phí nền tảng = 6% x 1.000.000 + 3.000 = 63.000đ; Seller nhận 937.000đ; 30.000đ ship đi cho GHN.
- **Trả hàng một phần:** hoàn lại cho Seller phần 6% của hàng đã trả, giữ 3.000đ cố định của đơn. Ví dụ: đơn 3 cái x 300.000đ, trả 1 cái. Phí gốc 57.000đ, hoàn 18.000đ, phí còn lại 6% x 600.000 + 3.000 = 39.000đ; Seller nhận 561.000đ (Buyer được hoàn 300.000đ).
- **Hủy hoặc hoàn cả đơn:** phí bằng 0, kể cả 3.000đ.

## 5. Ký gửi Online và Premium

Seller trả phí ký gửi cố định theo 3 tier trước khi phiên được xếp lịch. Ở Premium, Operations nhận hàng và chụp ảnh xác nhận, Auction chỉ đối chiếu với mô tả rồi mở phiên.

### 5.1 Điều kiện bắt đầu và báo giá

- Seller chỉ chọn sản phẩm đã được REVIEW duyệt ở Kho ký gửi. Gửi yêu cầu Online hoặc Premium tạo **Consignment Service Request** cho AUCTION; không tạo lại sản phẩm, không duyệt lại nội dung, không có bước định giá sơ bộ. AUCTION có SLA xử lý **2 ngày** kể từ khi Seller gửi yêu cầu hợp lệ.
- AUCTION nhập khoảng giá thị trường (Min, Max); hệ thống gợi ý Starting, Reserve (bắt buộc), Mua ngay (tùy chọn) và bước giá; nhân viên rà soát điều chỉnh theo quyền trước khi gửi.
- Bảng báo giá gồm giá thị trường, Starting, Reserve, Mua ngay (nếu có), bước giá và phí ký gửi theo tier. **Starting tối thiểu 100.000đ**; **Mua ngay phải cao hơn Reserve**.
- Seller có đúng ba lựa chọn: **Đồng ý**, **Yêu cầu xem xét lại Reserve**, **Rút sản phẩm**. Đồng ý dẫn vào thanh toán toàn bộ phí dịch vụ; yêu cầu xem xét lại tạo phiên bản báo giá mới, báo giá cũ hết hiệu lực. Không mở phiên trước khi trả phí.

### 5.2 Biểu phí ký gửi

Phí tính theo **giá trị thị trường do Auction thẩm định** (không dựa trên Starting hay Reserve), là số tiền cố định theo tier:

| Tier | Giá trị thị trường | Online | Premium |
| --- | --- | --- | --- |
| 1 | Dưới 5 triệu | 99.000đ | 299.000đ |
| 2 | Từ 5 triệu đến dưới 20 triệu | 199.000đ | 499.000đ |
| 3 | Từ 20 triệu trở lên | 299.000đ | 999.000đ |

- Premium cao hơn vì có thêm việc của Operations (nhận hàng, bảo quản, chụp ảnh xác nhận) và Auction (kiểm tra hàng).
- Mức phí đã bao gồm thuế (nếu có); MVP không tách VAT và không xuất hóa đơn. Khi vận hành thật sẽ mở BR riêng sau khi làm việc với kế toán hoặc tư vấn thuế.
- Bảng báo giá lưu phiên bản biểu phí tại thời điểm gửi, để Admin sửa biểu phí không làm đổi nghĩa vụ của hồ sơ cũ.
- Phí ký gửi khác hoàn toàn với phí mua trên sàn và hoa hồng đấu giá (mục 7).
- **Phí không hoàn** khi phiên UNSOLD (Seller được tái đấu giá miễn phí một lần, xem mục 6.7). Nếu Seller **không muốn** tái đấu giá (sau UNSOLD hoặc sau Winner bùng) thì được hoàn phí: Online hoàn 100%; Premium hoàn 100% nhưng Seller chịu ship hoàn hàng, và trừ phí kiểm định theo mục 5.5 nếu hàng đã được Operations nhận. Quy tắc hoàn phí chỉ áp dụng **một lần**; từ lần tái đấu giá thứ hai, phí tính như bình thường.

### 5.3 Online

1. Auction định giá và gửi bảng đề xuất.
2. Seller xác nhận và thanh toán toàn bộ phí Online.
3. Auction xếp lịch, thiết lập bước giá, giờ bắt đầu và kết thúc hợp lệ (thời gian trong quá khứ bị từ chối).
4. Phiên `ACTIVE`; Auction theo dõi chỉ đọc.
5. `ENDED`, `UNSOLD` hoặc luồng Winner.

Online **không có đơn gửi kho**: Seller giữ hàng và chỉ bàn giao GHN sau khi Winner thanh toán đủ.

### 5.4 Premium

1. Auction định giá và gửi bảng đề xuất.
2. Seller đồng ý và thanh toán **toàn bộ phí Premium**. Thanh toán thành công tự động tạo **đơn gửi hàng về kho** (có tracking chung cho Seller và Operations); không yêu cầu gửi hàng trước khi trả phí.
3. Seller gửi hàng theo tracking. **Operations nhận hàng thực tế**, chụp ảnh xác nhận theo chuẩn, tick checklist bốn mục (mục 5.6) và ghi chú. Bước này mới ghi nhận kho vật lý; không có bước nhập vị trí kho thủ công.
4. Hệ thống tạo task AUCTION "Kiểm tra hàng Premium". Auction đối chiếu ảnh và checklist của Operations với hồ sơ trong **1 ngày làm việc** kể từ khi Operations nhận hàng. Khớp thì xếp lịch; sai khác thì xử lý theo mục 5.6.
5. Theo dõi `ACTIVE`, `ENDED`; khi bán được và Winner thanh toán đủ thì Operations xuất kho bàn giao GHN.

Ảnh Operations chụp lúc nhận hiển thị trên phiên kèm nhãn "đã kiểm tra tại kho Luna Cyana". Ảnh và mô tả của Seller vẫn giữ nguyên; Auction chỉ chỉnh tiêu đề hoặc mô tả nhẹ nếu cần. **Không có bước ảnh và mô tả chuyên nghiệp riêng** của Auction.

### 5.5 Seller rút dịch vụ Premium sau khi đã trả phí

| Thời điểm rút | Phí ký gửi | Hàng hóa |
| --- | --- | --- |
| Chưa gửi hàng, hoặc hàng chưa tới kho | Hoàn 100% | Không có gì để trả |
| Hàng đã tới kho (Operations đã nhận), chưa xếp lịch | Giữ 20% làm phí kiểm định, hoàn 80% | Trả hàng cho Seller, Seller chịu ship hoàn |
| Đã xếp lịch (`SCHEDULED`) | Seller không tự rút | Muốn dừng phải qua luồng hủy phiên (mục 6.8) |

**Online đã trả phí** (bổ sung 22/11/2026): Seller rút được khi phiên chưa xếp lịch; Luna Cyana **giữ 20% phí, hoàn 80%** vào ví Seller (tỷ lệ cấu hình được). Đã xếp lịch thì cũng không tự rút, đi luồng hủy phiên. Rút trước khi trả phí thì không mất phí.

### 5.6 Hàng tới kho khác hồ sơ

Operations chỉ **ghi dữ kiện**, không kết luận. Checklist bốn mục; chỉ cần một mục là coi như sai khác đáng kể:

1. Khác sản phẩm đã khai.
2. Thiếu phụ kiện đã cam kết.
3. Hư hỏng hoặc trầy xước không có trong ảnh hồ sơ.
4. Nghi ngờ hàng giả.

Khi có sai khác, Operations ghi sự cố kèm ảnh, dừng xếp lịch. **Auction quyết định** một trong ba hướng:

| Hướng | Nội dung |
| --- | --- |
| 1. Điều chỉnh | Auction sửa giá trị, Reserve và tier. Tier thấp hơn thì hoàn phần chênh lệch; tier cao hơn thì không thu thêm. Seller phải đồng ý lại báo giá mới |
| 2. Rút | Seller rút; tính như dòng 2 bảng 5.5 (giữ 20%, hoàn 80%) |
| 3. Từ chối (nghi hàng giả hoặc khai sai cố ý) | Staff từ chối, không hoàn phí, Seller chịu ship hoàn, trừ 30 điểm uy tín (vi phạm nghiêm trọng) |

### 5.7 Seller theo dõi trước khi thành phiên

Seller thấy từng bước để biết hàng đang ở đâu: 1. Chờ Auction thẩm định; 2. Đã gửi báo giá; 3. Chờ thanh toán phí; 4. Chờ gửi hàng (Premium); 5. Đang vận chuyển về kho (Premium); 6. Đã nhận kho (Premium); 7. Auction đang kiểm tra (Premium); 8. Đã xếp lịch; 9. Đang đấu giá; 10. Kết thúc, kèm kết quả (bán, UNSOLD, Winner bùng). Online bỏ các bước 4 đến 7.

## 6. Đấu giá

Một phiên là một lô hàng, có hai cách bid (Manual Bid và Auto-bid) và một cách chốt ngay (Mua ngay). Mọi bid cần cọc đã khóa, cọc bằng 10% Starting.

### 6.1 Cấu hình và trạng thái phiên

- Trạng thái: `DRAFT` → `PENDING_REVIEW` → `SCHEDULED` → `ACTIVE` → `ENDED`; nhánh ngoại lệ `REJECTED` và `CANCELLED`. `UNSOLD`, `WINNER_PAYMENT_PENDING`, `TRANSACTION_NOT_COMPLETED` là kết quả hay nhánh xử lý liên quan, không nhất thiết thay tên trạng thái. Giờ bắt đầu hoặc kết thúc trong quá khứ bị từ chối.
- Phiên = **một lô** (một Event một Lot). Reserve bắt buộc; Mua ngay tùy chọn (phải cao hơn Reserve). **Starting tối thiểu 100.000đ.** Seller không được bid vào lô của chính mình.
- Seller xác nhận giá (qua Reserve) từ lúc nhận báo giá; không có bước Seller duyệt người thắng.

### 6.2 Bước giá và anti-sniping

- Mỗi phiên có **một bước giá cố định**, do Auction chọn khi cấu hình: 5%, 10%, 15% hoặc tùy chỉnh nhưng không thấp hơn 5% Starting. Bước tính từ Starting, không từ giá hiện tại. Làm tròn lên 1.000đ khi bước dưới 10.000đ, ngược lại lên 10.000đ. Các phiên khác nhau có thể có bước khác nhau, trong một phiên bước không đổi.
- Bid hợp lệ thấp nhất = **giá hiện tại cộng một bước**; chưa có lượt đặt nào thì bid đầu tiên được đặt **đúng bằng Starting**.
- **Anti-sniping:** bid hợp lệ trong 10 phút cuối cộng thêm 3 phút vào giờ kết thúc, **không giới hạn số lần**. Ví dụ phiên kết thúc 20:00, có bid lúc 19:55 thì kéo tới 20:03; bid lúc 20:01 thì kéo tới 20:04. Auto-bid cũng tính như bid thường. Mua ngay không cộng thời gian vì phiên đóng ngay.
- Thời gian và giá cập nhật gần thời gian thực (trễ tối đa 3 giây). Công nghệ truyền (WebSocket hay SSE) do đội kỹ thuật chọn.

Bảng ví dụ bước giá tối thiểu (mức 5% Starting, do BA gửi), làm tròn lên theo quy tắc trên:

| Starting | 5% tạm tính | Trường hợp | Bước giá sau làm tròn |
| --- | --- | --- | --- |
| 80.000đ | 4.000đ | dưới 10.000đ | 4.000đ |
| 135.000đ | 6.750đ | dưới 10.000đ | 7.000đ |
| 190.000đ | 9.500đ | dưới 10.000đ | 10.000đ |
| 300.000đ | 15.000đ | từ 10.000đ | 20.000đ |
| 1.500.000đ | 75.000đ | từ 10.000đ | 80.000đ |
| 10.000.000đ | 500.000đ | từ 10.000đ | 500.000đ |

### 6.3 Cọc

- Cọc = **10% Starting, làm tròn lên 10.000đ**; không còn sàn 5 triệu. Ví dụ Starting 100.000đ có cọc 10.000đ, Starting 5 triệu có cọc 500.000đ.
- Cọc là một mức cố định theo phiên, không đổi theo số lần bid hay giá bid. Buyer khóa cọc một lần khi tham gia; phải `LOCKED` trước khi bid, Auto-bid hoặc Mua ngay.
- Bidder thua được hoàn cọc khi phiên kết thúc. Winner trả phần còn lại (giá chốt trừ cọc) trong 24 giờ.

### 6.4 Manual Bid và Auto-bid

**Manual Bid** là Buyer tự nhập một giá mỗi lần bid. **Auto-bid** là Buyer nhập một mức trần, hệ thống bid thay cho đến mức đó. Hai cách chạy song song trong cùng một phiên.

1. **Điều kiện:** phiên `ACTIVE`, cọc `LOCKED`, Buyer không phải Seller của phiên.
2. **Mức trần hợp lệ:** từ giá hiện tại cộng một bước trở lên (chưa có lượt đặt nào thì từ Starting); thấp hơn thì từ chối ngay lúc nhập.
3. **Cách đặt:** hệ thống chỉ đặt mức thấp nhất để dẫn đầu (cao hơn đối thủ đúng một bước), không bid thẳng tới trần. Mỗi khi có bid khác, hệ thống tự nâng tới tối đa bằng trần.
4. **Trần khác nhau:** trần cao hơn dẫn đầu; giá bằng trần thấp hơn cộng một bước (không vượt trần cao).
5. **Trần bằng nhau:** người đến trước giữ ưu tiên, tính theo thời điểm ghi nhận của máy chủ (chính xác tới mili giây). Người sau nhận thông báo. Máy chủ xử lý từng yêu cầu lần lượt, không xử lý hai yêu cầu cùng lúc.
6. **Giới hạn:** trần không được vượt giá Mua ngay. Muốn chốt thì Buyer bấm Mua ngay.
7. **Điều chỉnh:** trần chỉ được tăng, không hạ xuống thấp hơn mức đang giữ. Buyer tắt Auto-bid bất cứ lúc nào; các bid đã đặt vẫn có hiệu lực (không rút được); tắt không mở khóa cọc sớm.
8. **Bí mật:** trần ẩn với mọi người khác, kể cả Seller.
9. **Anti-sniping:** Auto-bid trong 10 phút cuối cũng kích hoạt cộng 3 phút. Hai Auto-bid đấu nhau được tính kết quả ngay một lần nên chỉ cộng một lần 3 phút.

Ví dụ: Starting 10 triệu, cọc 1 triệu, bước 500.000đ, giá hiện tại 12 triệu. A nhập trần 15 triệu: hệ thống đặt cho A 12,5 triệu. B bid tay 13 triệu: A được nâng lên 13,5 triệu. B bid 14,5 triệu: A lên 15 triệu (hết trần). B bid 15,5 triệu: A thua, B dẫn đầu.

### 6.5 Mua ngay

Nút Mua ngay **hiện suốt phiên** (không ẩn theo mức giá). Chín luật:

1. Điều kiện: phiên `ACTIVE`, cọc `LOCKED`, Buyer không phải Seller.
2. Giá Mua ngay phải cao hơn Reserve (kiểm tra khi cấu hình).
3. Bấm Mua ngay: phiên kết thúc ngay, người bấm thành Winner ở đúng giá Mua ngay; các bidder khác (kể cả người đang dẫn đầu) được hoàn cọc ngay.
4. Winner có 24 giờ trả phần còn lại; bùng thì như Winner bùng thường (mục 6.7).
5. Hoa hồng 6% x giá Mua ngay.
6. Bid tay chạm hoặc vượt giá Mua ngay không được nhận như bid thường; hiện hộp xác nhận "Bạn muốn Mua ngay với giá X?".
7. Auto-bid không vượt giá Mua ngay; khi giá sát Mua ngay, Auto-bid dừng.
8. Hai người bấm cùng lúc: máy chủ xử lý lần lượt, người đến trước thắng, người sau nhận "phiên đã kết thúc".
9. Không cộng thêm thời gian anti-sniping.

### 6.6 Kết thúc phiên

- **Không đạt Reserve:** `UNSOLD`, hoàn 100% cọc cho mọi người tham gia. Seller có thể yêu cầu tái đấu giá (mục 6.7). Không phát sinh hoa hồng.
- **Đạt Reserve:** người dẫn đầu là Winner, có **24 giờ** trả phần còn lại sau trừ cọc; bidder thua được hoàn cọc.
- **Lỗi do VNPAY, cổng thanh toán hoặc hệ thống:** không tự động phạt; chuyển Staff xác minh trước khi tịch thu cọc hoặc trừ điểm.

### 6.7 Winner bùng và tái đấu giá

- Winner không thanh toán đủ trong 24 giờ do lỗi cá nhân: **tịch thu 100% cọc**, chia **70% Seller, 30% nền tảng**, trừ **20 điểm uy tín**, đóng giao dịch, **không mời bidder thứ hai**. Không có bước kiểm tra thông đồng: nếu có liên kết giữa Seller và Winner thì cả hai vẫn mất 30% cho nền tảng.
- **Tái đấu giá (sau UNSOLD hoặc Winner bùng):** Staff phải hỏi Seller có muốn tái đấu giá hay không. Muốn thì được tái đấu giá **miễn phí phí ký gửi một lần**; Auction lập lịch lại, không tự động. Không muốn thì đóng và hoàn phí ký gửi theo mục 5.2. Từ lần tái đấu giá thứ hai trở đi, phí ký gửi tính như bình thường. Tái đấu giá bán được vẫn chịu hoa hồng.

### 6.8 Hủy phiên

| Reserve của phiên | Ai quyết định |
| --- | --- |
| Dưới 50 triệu | Auction Staff tự quyết, phải ghi lý do và bằng chứng |
| Từ 50 triệu trở lên | Auction Staff gửi đơn lên Admin duyệt, kèm lý do và bằng chứng |

Phiên đã có bid khi bị hủy thì hoàn 100% cọc, không phạt ai. Trang theo dõi phiên vẫn **chỉ đọc**; hủy phiên là thao tác riêng, không phải can thiệp trực tiếp vào bid. Không có tạm dừng, đình chỉ, rút bid hay đình chỉ bidder. Không sửa lịch sử bid, người thắng hay thông tin Seller đã xác nhận.

### 6.9 Hiển thị

- Khách chưa đăng nhập xem chi tiết phiên, giá hiện tại và thời gian còn lại, **không thấy danh sách bid**. Người đã đăng nhập thấy danh sách bid với tên ẩn danh.
- Giao diện Staff không có nút bid, bid giả hay can thiệp trực tiếp phiên. Bố cục theo dõi: ảnh bên trái, bid log bên phải, thông tin sản phẩm, giá và thời gian bên dưới.

## 7. Vận chuyển, Return, Payout và phí tổng hợp

### 7.1 Vận chuyển (GHN demo)

- Đơn vị vận chuyển trong MVP là **GHN ở chế độ demo**. Seller tạo vận đơn trong thời hạn ở mục 4.3; "GHN đã quét" nghĩa là GHN đã lấy hàng khỏi Seller.
- Sau khi GHN lấy hàng, Buyer không được hủy và Seller không được hủy. Chỉ còn luồng Return (mục 7.2).
- Phí vận chuyển do Buyer trả. **Khai giá bắt buộc bằng giá trị đơn hàng**: hệ thống tự điền, Seller không sửa thấp hơn; phí bảo hiểm nằm trong phí vận chuyển.
- Hàng đấu giá và hàng ký gửi do Operations gửi đi từ kho Luna Cyana, theo cùng quy tắc khai giá.
- GHN không lấy hàng sau 4 ngày dù Seller đã tạo vận đơn đúng hạn: Staff xử lý với GHN, Seller không bị phạt.

### 7.2 Return (đổi trả)

1. **Thời hạn:** Buyer yêu cầu Return trong 7 ngày kể từ khi giao thành công. Hàng đấu giá cũng có Return 7 ngày, nhưng chỉ trả nguyên cả lô.
   - **Xác nhận sớm (v0.8.3):** Buyer thấy hàng ổn có thể bấm **Đã nhận được hàng** (cả đơn Mua trên sàn và đơn đấu giá). Đơn chuyển `COMPLETED` ngay và Buyer **không yêu cầu Return được nữa**; giao diện hỏi lại trước khi xác nhận. Không có Return đang xử lý mới xác nhận được.
   - Buyer không bấm (muốn dùng thử hoặc quên): hết 7 ngày không Return thì hệ thống tự hoàn tất đơn, áp dụng cho cả đơn đấu giá.
2. **Lý do hợp lệ:** hàng sai mô tả, hàng lỗi, thiếu hàng, hư hỏng trong vận chuyển. Support phân loại; Seller có thể phản hồi trước khi Support quyết định.
3. **Gửi trả:** Buyer có 7 ngày gửi hàng về sau khi yêu cầu được chấp nhận. Quá hạn thì yêu cầu tự đóng.
4. **Phí gửi trả:** Seller chịu khi lý do hợp lệ. Hàng hư do vận chuyển thì Seller không phải chịu phí gửi trả (xem 7.3).
5. **Hoàn tiền:** không có hoàn một phần mà Buyer vẫn giữ hàng. Với đơn nhiều sản phẩm, trả một phần thì hoàn đúng phần trả (xem 7.5).
6. **Tồn kho:** Return không tự cộng lại kho; Seller tự điều chỉnh sau khi nhận lại hàng.
7. **Điểm uy tín:** Return thành công không tự trừ điểm Seller; Staff có thể xử lý riêng nếu có vi phạm. Đơn có Return trong 7 ngày thì không được cộng +2 điểm (mục 8).

### 7.3 Hàng hư hỏng do vận chuyển

- **GHN chịu trách nhiệm.** Seller chụp ảnh đóng gói trước khi giao GHN; Buyer quay video hoặc chụp ảnh khi mở hàng.
- Support phân loại "hư do vận chuyển" hay "hàng lỗi từ đầu". Hư do vận chuyển: Seller không chịu phí gửi trả.
- Nền tảng ghi nhận trạng thái khiếu nại GHN (demo, chưa gọi GHN thật). Tiền bồi thường, nếu có, thuộc về Seller.
- Trong lúc chờ GHN, **Seller tạm chịu** phần hoàn cho Buyer; nền tảng không ứng trước.

### 7.4 COD

- Tiền COD đi từ GHN về nền tảng. Finance đối soát theo mã vận đơn rồi mới chuyển Payment sang `PAID`; tự động xác nhận đơn COD không có nghĩa là đã thanh toán.
- GHN trả tiền chậm quá 7 ngày: payout của Seller chờ, nền tảng không ứng trước.
- Số tiền lệch: tạo sự cố, giữ payout cho đến khi xử lý xong.
- Phí thu hộ COD nằm trong phí vận chuyển do Buyer trả.
- Buyer từ chối nhận COD: trừ 10 điểm. Phí gửi trả là khoản nợ của Buyer; nếu không thu được thì Seller tạm chịu.

### 7.5 Phí và hoa hồng tổng hợp

| Loại giao dịch | Phí / hoa hồng | Ai trả | Khi hoàn trả |
| --- | --- | --- | --- |
| Mua trên sàn | 6% giá hàng (không gồm vận chuyển) + 3.000đ mỗi đơn | Seller (trừ vào payout) | Hoàn hủy hoặc hoàn toàn bộ: phí 0. Trả một phần: hoàn 6% phần trả, giữ 3.000đ |
| Đấu giá | 6% giá chốt (hoặc giá Mua ngay) | Seller | Return thành công: hoàn 100% hoa hồng |
| Phí ký gửi Online | 99.000 / 199.000 / 299.000đ theo Giá trị thị trường thẩm định | Seller | Không hoàn khi UNSOLD; hoàn theo mục 5.2/6.7 khi Winner bùng hoặc Seller không tái đấu giá |
| Phí ký gửi Premium | 299.000 / 499.000 / 999.000đ | Seller | Rút: hoàn 100% hoặc 80% theo mục 5.5; không hoàn khi UNSOLD |

Mức ký gửi theo giá trị: dưới 5 triệu, từ 5 đến dưới 20 triệu, từ 20 triệu trở lên. Phí đã gồm thuế, MVP không tách VAT.

Ví dụ Mua trên sàn: Buyer mua 3 sản phẩm x 300.000đ = 900.000đ, phí 6% = 54.000đ + 3.000đ = 57.000đ, Seller nhận 843.000đ. Buyer trả lại 1 sản phẩm: Buyer được hoàn 300.000đ, nền tảng hoàn 18.000đ phí, Seller thực nhận 561.000đ.

### 7.6 Payout

- Payout cho Seller chỉ phát sinh sau khi giao thành công **và** hết 7 ngày Return mà không có yêu cầu nào đang xử lý. Buyer xác nhận đã nhận hàng (mục 7.2) thì không chờ hết 7 ngày (v0.8.3).
- Số payout = tiền hàng trừ hoa hồng, phí và các khoản Seller tạm chịu (mục 7.3), cộng các khoản bồi thường thuộc về Seller.
- COD chỉ được payout sau khi Finance đã đối soát tiền về (mục 7.4). Đơn có sự cố thì giữ payout.
- Finance duyệt và ghi nhận từng lần chi; mọi thay đổi số tiền cần lý do và lưu vết.

## 8. Điểm uy tín

### 8.1 Quy tắc chung

- Mọi tài khoản Buyer và Seller **bắt đầu ở 100 điểm**, trần 100, sàn 0. Mỗi thay đổi điểm được ghi vào sổ cái (ledger) kèm lý do, thời điểm và người thực hiện.
- **Cộng điểm:** +2 điểm cho mỗi đơn chỉ sau khi giao thành công và qua 7 ngày không có Return (hoặc ngay khi Buyer xác nhận đã nhận hàng, v0.8.3), áp dụng cho cả Buyer và Seller, kể cả đơn đấu giá. Tối đa 10 điểm mỗi ngày. Không có giá trị đơn tối thiểu.
- Điểm không vượt quá 100, nên tài khoản đang đủ 100 điểm sẽ không cộng thêm.

### 8.2 Các mức điểm

| Điểm | Trạng thái | Hệ quả |
| --- | --- | --- |
| 80 đến 100 | Bình thường | Không hạn chế |
| 50 đến 79 | Cảnh báo | Hiện cảnh báo cho người dùng, chưa hạn chế chức năng |
| 20 đến 49 | Hạn chế tự động | Buyer không được bid mới hoặc Mua ngay. Seller không đăng sản phẩm mới hoặc ký gửi mới, nhưng vẫn cập nhật số lượng sản phẩm đã đăng |
| Dưới 20 | Khóa tự động | Khóa tài khoản và báo Admin |

Hạn chế không hủy các phiên hoặc đơn đang chạy; nghĩa vụ đã phát sinh vẫn phải hoàn tất.

### 8.3 Bảng điểm trừ và điểm cộng

| Sự kiện | Điểm |
| --- | --- |
| Đơn thành công, hết 7 ngày không Return (mỗi đơn, tối đa 10 mỗi ngày) | +2 |
| Winner bùng thanh toán đấu giá | -20 |
| Seller hủy đơn từ giờ 24 đến 48 (không phải bất khả kháng) | -10 |
| Seller không tạo vận đơn, tự hủy ở mốc 72 giờ | -20 |
| Buyer từ chối nhận hàng COD | -10 |
| Hàng Premium bị từ chối (sai khác nghiêm trọng, nghi giả) | -30 |

Seller hủy đơn trong 1 giờ đầu hoặc từ giờ 1 đến 24 khi GHN chưa lấy hàng thì không bị trừ. Các mức khác do Admin điều chỉnh trong cấu hình; bảng này là mức mặc định của MVP.

### 8.4 Mở khóa, điều chỉnh và khiếu nại

- **Admin mở khóa** tài khoản và bắt buộc đặt điểm từ 20 trở lên. Admin được điều chỉnh điểm thủ công kèm lý do, mọi thao tác ghi vào sổ cái.
- **Khiếu nại:** người dùng gửi trong 7 ngày kể từ khi bị trừ điểm, qua ticket Support. Support đề xuất, **Admin duyệt**. Nếu chấp nhận thì hoàn điểm, ghi một dòng đảo trong sổ cái, không xóa dòng cũ.
- Sự kiện do VNPAY, GHN hoặc lỗi hệ thống không tự động trừ điểm; Staff xác minh trước (xem 4.3 và 6.6).

## 9. Staff và Admin

### 9.1 Năm nhóm Staff

| Nhóm | Việc chính |
| --- | --- |
| REVIEW | Duyệt sản phẩm (mục 3), đối chiếu brand/serial với ảnh |
| AUCTION | Nhận yêu cầu ký gửi, thẩm định, báo giá, khởi tạo và theo dõi phiên (chỉ đọc), hủy phiên, tái đấu giá |
| OPERATIONS | Nhận hàng tại kho, chụp ảnh xác nhận, tick checklist 4 mục, giao hàng đấu giá và ký gửi, điều chỉnh tồn kho |
| FINANCE | Đối soát COD, hoàn tiền, payout, phí ký gửi, ghi sổ |
| SUPPORT | Khiếu nại, Return, phân loại hàng hư do vận chuyển, ticket điểm uy tín |

Một Staff có thể thuộc nhiều nhóm; quyền là tập hợp quyền của các nhóm đó. Khi Staff mất quyền nhóm nào, nhiệm vụ đang giữ thuộc nhóm đó bị thu hồi ngay.

### 9.2 Quyền Admin

- Admin **chỉ xem** ma trận quyền của nhóm (GET). MVP **không làm** sửa quyền qua giao diện hay `PUT /admin/staff-groups/{g}/policy`; thay đổi quyền do seed/cấu hình.
- Admin: gán nhóm cho Staff, gán lại nhiệm vụ (mục 9.3), duyệt hủy phiên từ 50 triệu, mở khóa và điều chỉnh điểm, duyệt khiếu nại điểm, nhận cảnh báo tài khoản bị khóa tự động.

### 9.3 Hàng đợi nhiệm vụ

1. **REVIEW:** nhận nhiệm vụ có hạn giữ (lease) 2 giờ, giữ nhiều nhiệm vụ cùng lúc không giới hạn. Quá hạn thì nhiệm vụ tự trả về `OPEN`.
2. **AUCTION, SUPPORT, FINANCE, OPERATIONS:** không dùng lease. Nhiệm vụ 24 giờ không có hoạt động thì cảnh báo Admin, Admin gán lại. Mỗi Staff giữ tối đa 5 nhiệm vụ cùng lúc.
3. **Thứ tự hiển thị:** SLA gần hết hạn trước; bằng nhau thì nhiệm vụ cũ hơn trước.
4. **Bộ lọc:** Chưa ai nhận, Của tôi, Của đồng nghiệp, Tất cả. Nhiệm vụ của đồng nghiệp chỉ đọc.
5. Mỗi nhiệm vụ làm ở nhóm nào thì chỉ Staff nhóm đó (có quyền) mới thao tác được; Staff không thao tác nhiệm vụ đang do người khác giữ.

### 9.4 Thông báo và nhật ký

- Staff nhận thông báo khi có nhiệm vụ mới trong nhóm, nhiệm vụ sắp quá SLA và khi nhiệm vụ bị thu hồi.
- Mọi hành động của Staff và Admin (duyệt, hủy, hoàn tiền, điều chỉnh điểm, điều chỉnh tồn kho) được ghi nhật ký có người làm, thời điểm, lý do và giá trị trước sau.
- Hiệu suất Staff (thưởng) nằm ngoài MVP.

## 10. Máy trạng thái

Mỗi bảng liệt kê các bước chuyển hợp lệ. Chuyển trạng thái ngoài bảng là không hợp lệ và phải bị từ chối.

### 10.1 Sản phẩm

| Từ | Sang | Điều kiện |
| --- | --- | --- |
| DRAFT | REVIEW | Seller gửi duyệt, đủ ảnh và mô tả |
| REVIEW | ACTIVE | Staff duyệt |
| REVIEW | REJECTED | Staff từ chối, có lý do |
| REJECTED | REVIEW | Seller sửa rồi gửi lại |
| ACTIVE | ACTIVE (bản chỉnh sửa chờ duyệt) | Đổi nội dung: bản cũ vẫn hiển thị cho tới khi bản mới được duyệt |
| ACTIVE | INACTIVE | Seller ẩn hoặc hết hàng |

### 10.2 Đơn Mua trên sàn

| Từ | Sang | Điều kiện |
| --- | --- | --- |
| PENDING\_PAYMENT | CONFIRMING | VNPAY thành công, hoặc đặt COD, hoặc trả bằng Ví Luna Cyana |
| PENDING\_PAYMENT | CANCELLED | Hết 15 phút giữ hàng, thanh toán lỗi, hoặc Buyer tự hủy đơn VNPAY đang chờ |
| CONFIRMING | CONFIRMED | Seller xác nhận, hoặc tự xác nhận sau 1 giờ |
| CONFIRMING | CANCELLED | Seller từ chối trong 1 giờ đầu, hoặc Buyer hủy trước khi GHN lấy hàng |
| CONFIRMED | SHIPPING | GHN đã quét (lấy hàng) |
| CONFIRMED | CANCELLED | Seller hủy theo mốc thời gian (mục 4.3), hoặc tự hủy 72 giờ |
| SHIPPING | DELIVERED | Giao thành công |
| SHIPPING | RETURNING | Giao thất bại hoặc Buyer từ chối COD |
| DELIVERED | RETURN\_REQUESTED | Buyer yêu cầu trong 7 ngày |
| DELIVERED | COMPLETED | Hết 7 ngày không Return, hoặc Buyer bấm Đã nhận được hàng (v0.8.3); đủ điều kiện +2 điểm và payout, không Return được nữa |
| RETURN\_REQUESTED | RETURNED | Support chấp nhận và hàng về đủ |
| RETURN\_REQUESTED | COMPLETED | Support từ chối hoặc quá hạn gửi trả |

Một giỏ nhiều Seller tách thành nhiều đơn, mỗi đơn chạy máy trạng thái riêng. VNPAY thanh toán một lần nhưng hoàn theo từng đơn.

### 10.3 Phiên đấu giá và kết quả

| Từ | Sang | Điều kiện |
| --- | --- | --- |
| DRAFT | PENDING\_REVIEW | Auction đã cấu hình đủ (Reserve, Starting, bước, giờ) |
| PENDING\_REVIEW | SCHEDULED | Được duyệt |
| PENDING\_REVIEW | REJECTED | Bị từ chối, có lý do |
| SCHEDULED | ACTIVE | Đến giờ bắt đầu |
| ACTIVE | ENDED | Hết giờ (kể cả anti-sniping) hoặc có Mua ngay |
| SCHEDULED, ACTIVE | CANCELLED | Hủy theo mục 6.8 |

Sau `ENDED`: không đạt Reserve là `UNSOLD`; đạt Reserve thì Winner có 24 giờ thanh toán (`WINNER_PAYMENT_PENDING`); thanh toán đủ sinh đơn giao hàng; không đủ là `TRANSACTION_NOT_COMPLETED`.

### 10.4 Yêu cầu ký gửi

Trạng thái Online và Premium và các bước mà Seller theo dõi được mô tả ở mục 5.7 (10 trạng thái). Khi Seller rút hoặc bị từ chối, phí hoàn theo mục 5.5 và 5.6.

### 10.5 Tiền cọc và thanh toán

| Đối tượng | Trạng thái | Ghi chú |
| --- | --- | --- |
| Cọc | NONE, LOCKED, RELEASED, FORFEITED | LOCKED một lần, RELEASED khi hoàn, FORFEITED khi Winner bùng (70/30) |
| Payment | PENDING, PAID, FAILED, REFUNDED | COD chỉ PAID sau đối soát |
| Payout | PENDING, ON\_HOLD, PAID | ON\_HOLD khi sự cố hoặc GHN chưa trả tiền COD |

## 11. Bảng quy tắc nghiệp vụ hợp nhất (BR Register)

Toàn bộ mục 11 (83 mã BR: 69 mã của v0.7 và 14 mã mới của v0.8) nằm ở đầu file [business-rules.md](business-rules.md), phần **"Bảng quy tắc nghiệp vụ hợp nhất (BR Register) v0.8"**. Cột "Mục" trong bảng đó trỏ về các mục của tài liệu này.

## 12. Kịch bản nghiệm thu

Mỗi kịch bản dùng để QA kiểm tra quy tắc mới hoặc đã đổi trong v0.8. Các kịch bản của v0.7 không nêu lại chỉ được giữ nguyên nếu quy tắc liên quan ở mục 11 có trạng thái Giữ.

### 12.1 Đấu giá

| # | Kịch bản | Kết quả mong đợi | BR |
| --- | --- | --- | --- |
| AT-01 | Phiên Starting 100.000đ | Cọc 10.000đ; Starting dưới 100.000đ bị từ chối khi cấu hình | BR-AUC-01, BR-DEP-01 |
| AT-02 | Starting 5 triệu, bước 10% | Cọc 500.000đ; bid thấp nhất = giá hiện tại + 500.000đ | BR-DEP-01, BR-BID-01 |
| AT-03 | Buyer chưa khóa cọc bid | Bị từ chối, yêu cầu khóa cọc | BR-DEP-01 |
| AT-04 | A nhập trần 15 triệu khi giá 12 triệu, bước 500.000đ | Hệ thống đặt cho A 12,5 triệu (không bid thẳng 15 triệu); trần không lộ với người khác | BR-BID-05 |
| AT-05 | A trần 15 triệu, B bid tay 15,5 triệu | A thua, B dẫn đầu, A nhận thông báo | BR-BID-05 |
| AT-06 | Trần nhập thấp hơn giá hiện tại + bước | Từ chối ngay lúc nhập | BR-BID-05 |
| AT-07 | A hạ trần từ 15 xuống 14 triệu | Bị từ chối; tăng trần thì được | BR-BID-05 |
| AT-08 | A tắt Auto-bid giữa phiên | Các bid đã đặt giữ nguyên, cọc vẫn khóa | BR-BID-05 |
| AT-09 | A và B cùng trần 14 triệu, A vào trước | A dẫn đầu theo giờ máy chủ; B nhận thông báo | BR-BID-06 |
| AT-10 | Trần lớn hơn giá Mua ngay | Bị từ chối | BR-BID-05 |
| AT-11 | Bid lúc còn 5 phút (kể cả do Auto-bid) | Giờ kết thúc cộng 3 phút; lặp lại không giới hạn; hai Auto-bid đấu nhau chỉ cộng một lần | BR-BID-02 |
| AT-12 | Buyer bấm Mua ngay lúc phiên ACTIVE | Phiên kết thúc ngay, Buyer là Winner đúng giá Mua ngay, bidder khác hoàn cọc, không cộng giờ | BR-BID-03 |
| AT-13 | Hai Buyer bấm Mua ngay cùng lúc | Người đến trước thắng; người sau nhận "phiên đã kết thúc" | BR-BID-06 |
| AT-14 | Phiên hết giờ, giá thấp hơn Reserve | UNSOLD, hoàn 100% cọc, không phát sinh hoa hồng | BR-AUC-02 |
| AT-15 | Winner không trả trong 24 giờ | Tịch thu 100% cọc: 70% Seller, 30% nền tảng; trừ 20 điểm; không mời bidder thứ hai | BR-AUC-04 |
| AT-16 | Sau UNSOLD, Seller muốn tái đấu giá | Miễn phí phí ký gửi lần đầu; lần hai tính phí | BR-CON-03 |
| AT-17 | Sau UNSOLD, Seller không muốn tái đấu giá | Đóng, hoàn phí ký gửi (một lần) | BR-FEE-05 |
| AT-18 | Hủy phiên Reserve 30 triệu / 80 triệu, đã có bid | 30 triệu: Auction tự quyết; 80 triệu: phải qua Admin; cả hai hoàn 100% cọc, không phạt | BR-AUC-06, BR-STA-05 |
| AT-19 | Khách chưa đăng nhập xem phiên | Thấy giá và thời gian, không thấy danh sách bid; đăng nhập thấy bid ẩn danh | BR-AUC-07 |

### 12.2 Ký gửi

| # | Kịch bản | Kết quả mong đợi | BR |
| --- | --- | --- | --- |
| AT-20 | Online, giá thẩm định 4 triệu / 10 triệu / 25 triệu | Phí 99.000 / 199.000 / 299.000đ | BR-FEE-01, BR-FEE-03 |
| AT-21 | Premium, cùng ba mức giá | Phí 299.000 / 499.000 / 999.000đ | BR-FEE-01, BR-FEE-03 |
| AT-22 | Premium, Seller rút khi hàng chưa về kho | Hoàn 100% | BR-CON-02 |
| AT-23 | Premium, Seller rút khi hàng đã về kho, chưa lên lịch | Giữ 20%, hoàn 80%; Seller trả phí gửi trả | BR-CON-02 |
| AT-24 | Premium đã SCHEDULED, Seller muốn rút | Không được rút; phải qua luồng hủy phiên | BR-CON-02 |
| AT-25 | Ops tick "nghi hàng giả" | Auction kiểm tra trong 1 ngày làm việc, quyết định điều chỉnh, rút hoặc từ chối | BR-APP-01 |
| AT-26 | Thẩm định lại hạng thấp hơn / cao hơn | Thấp hơn: hoàn chênh lệch; cao hơn: không thu thêm; Seller đồng ý lại | BR-APP-02 |
| AT-27 | Từ chối do sai khác nghiêm trọng | Không hoàn phí, Seller trả gửi trả, trừ 30 điểm | BR-APP-02 |

### 12.3 Mua trên sàn, giỏ hàng, vận chuyển và Return

| # | Kịch bản | Kết quả mong đợi | BR |
| --- | --- | --- | --- |
| AT-28 | Giỏ có sản phẩm của 2 Seller, thanh toán VNPAY | Một lần thanh toán, tách 2 đơn; hoàn theo từng đơn | BR-CART-01 |
| AT-29 | Seller không phản hồi sau 1 giờ | Đơn tự xác nhận; COD tự xác nhận không phải đã thanh toán | BR-FP-01, BR-COD-01 |
| AT-30 | Seller hủy ở giờ thứ 20 (GHN chưa lấy) / giờ thứ 20 (GHN đã lấy) | Không phạt, hoàn tồn kho một lần / không được hủy | BR-SEL-01, BR-INV-09 |
| AT-31 | Seller hủy ở giờ thứ 36 | Trừ 10 điểm (trừ khi bất khả kháng đã xác minh) | BR-SEL-01 |
| AT-32 | Seller không tạo vận đơn đến giờ 48 và 72 | 48: cảnh báo; 72: tự hủy, trừ 20 điểm | BR-SEL-01 |
| AT-33 | Đã tạo vận đơn đúng hạn nhưng GHN không lấy sau 4 ngày | Staff xử lý, Seller không bị phạt | BR-SHIP-01 |
| AT-34 | Đơn 3 x 300.000đ, Buyer trả 1 | Phí ban đầu 57.000đ; hoàn 18.000đ; Seller nhận 561.000đ; Buyer được hoàn 300.000đ | BR-FP-02 |
| AT-35 | Đơn bị hủy hoặc hoàn toàn bộ | Phí 0 | BR-FP-02 |
| AT-36 | Hàng hư do vận chuyển | Support phân loại; Seller không chịu phí gửi trả; ghi trạng thái khiếu nại GHN | BR-SHIP-02 |
| AT-37 | Khai giá khi tạo vận đơn | Tự điền bằng giá trị đơn, không sửa thấp hơn | BR-SHIP-02 |
| AT-38 | Buyer từ chối nhận COD | Trừ 10 điểm; phí gửi trả là nợ Buyer | BR-COD-01 |
| AT-39 | GHN trả tiền COD chậm hơn 7 ngày | Payout chờ, nền tảng không ứng trước | BR-COD-01, BR-FIN-02 |
| AT-40 | Return hàng đấu giá thành công | Hoàn 100% hoa hồng 6%; phí ký gửi không hoàn | BR-FEE-04 |
| AT-41 | Seller giảm tồn kho xuống dưới số đang giữ | Bị từ chối | BR-INV-09 |
| AT-42 | Seller sửa mô tả sản phẩm ACTIVE | Tạo bản chỉnh sửa chờ duyệt; bản cũ vẫn hiển thị; đơn cũ giữ snapshot | BR-MOD-04 |

### 12.4 Điểm uy tín và Staff

| # | Kịch bản | Kết quả mong đợi | BR |
| --- | --- | --- | --- |
| AT-43 | Điểm 45 | Buyer không bid mới; Seller không đăng mới nhưng cập nhật được số lượng hàng đã đăng | BR-REP-02 |
| AT-44 | Điểm xuống 15 | Tự khóa, báo Admin | BR-REP-02 |
| AT-45 | Admin mở khóa, đặt 10 điểm | Bị từ chối; phải từ 20 trở lên | BR-REP-03 |
| AT-46 | Điểm đang 100, đơn hoàn tất | Không tăng vượt 100; đơn có Return trong 7 ngày không được +2 | BR-REP-01 |
| AT-47 | Khiếu nại điểm ngày thứ 8 | Không nhận; trong 7 ngày: Support đề xuất, Admin duyệt, ghi dòng đảo | BR-REP-03 |
| AT-48 | REVIEW Staff nhận nhiều task; quá 2 giờ không xử lý | Task về OPEN; không giới hạn số task | BR-TASK-01, BR-TASK-02 |
| AT-49 | Staff nhóm khác giữ task 24 giờ không hoạt động; giữ 6 task | Cảnh báo Admin; không nhận quá 5 task | BR-TASK-01, BR-TASK-02 |
| AT-50 | Admin gọi PUT sửa quyền nhóm | Không có API; chỉ GET ma trận | BR-STA-07 |

## 13. Điểm còn mở và ngoài MVP

### 13.1 Ngoài MVP (chốt không làm)

- Voucher và khuyến mãi, kể cả voucher cho giỏ nhiều Seller.
- Thưởng hiệu suất Staff.
- Khiếu nại GHN thật (MVP chỉ ghi trạng thái demo).
- Tách VAT và xuất hóa đơn (phí đã gồm thuế).
- Tự động phát hiện thông đồng giữa Seller và Winner.
- Admin sửa ma trận quyền nhóm Staff qua giao diện hoặc `PUT /admin/staff-groups/{g}/policy`.
- Phê duyệt kép cho payout (BR-FIN-03).
- Tạm dừng, đình chỉ phiên, rút bid, đình chỉ bidder.
- Nền tảng ứng trước tiền cho Seller khi GHN bồi thường chậm hoặc GHN chậm trả COD.

### 13.2 Đã chốt trong v0.8 (đóng câu hỏi mở của v0.7)

Các câu OPEN-01 đến OPEN-18 của v0.7 đã được xử lý qua các quyết định ở mục 1 (bảng 24 quyết định) và được phản ánh vào mục 11. Các mã đã chuyển trạng thái "Đóng": BR-TASK-04, BR-FEE-03, BR-DEP-02, BR-AUC-05.

### 13.3 Còn mở (cần quyết định trước khi làm)

| # | Vấn đề | Đề xuất tạm | Ai quyết |
| --- | --- | --- | --- |
| OPEN-A | Công nghệ truyền thời gian thực (WebSocket hay SSE) | Đội kỹ thuật chọn miễn đạt trễ 3 giây | Dev lead |
| OPEN-B | Ngưỡng điểm trừ của các sự kiện phụ (nếu phát sinh thêm) | Dùng bảng ở mục 8.3, Admin điều chỉnh qua cấu hình | BA và Admin |
| OPEN-C | Mức phí Online/Premium có thể cần điều chỉnh sau demo | Giữ cấu hình được, không ghi cứng trong code | BA |
| OPEN-D | Giỏ nhiều Seller là tính năng lớn, cần tách ticket và lịch làm | Tách thành nhiều ticket sau Sprint 5 | BA và Dev lead |

## 14. Ảnh hưởng tới code và Jira

Tên hệ thống đổi thành Luna Cyana chỉ ở tài liệu và giao diện; tên kỹ thuật (package, bảng, đường dẫn API) giữ nguyên.

### 14.1 Thay đổi lớn so với code hiện tại

| Khu vực | Thay đổi | Mức độ |
| --- | --- | --- |
| Auto-bid | Thêm tính năng mới: trần, nâng dần, tie-break theo giờ máy chủ, tắt/tăng trần | Lớn |
| Giỏ hàng nhiều Seller | Thêm giỏ, tách đơn theo Seller, VNPAY một lần, hoàn theo đơn | Lớn, cần tách ticket |
| Cọc | Bỏ sàn 5 triệu, làm tròn 10.000đ, Starting tối thiểu 100.000đ | Nhỏ |
| Bước giá | Một bước cố định theo phiên | Nhỏ |
| Mua ngay | Hiện suốt phiên, đóng phiên ngay, hoàn cọc người khác, đổi tên nút "Mua trên sàn" cho bán trực tiếp | Trung bình |
| Winner bùng | Tịch thu chia 70/30, trừ 20 điểm, quy trình tái đấu giá miễn phí một lần, hoàn phí | Trung bình |
| Hủy phiên | Ngưỡng 50 triệu, trình Admin | Nhỏ |
| Phí ký gửi | Phí cố định theo 3 bậc giá trị thẩm định; hoàn phí theo tình huống | Trung bình |
| Luồng Premium | Operations nhận hàng, checklist 4 mục, Auction kiểm tra 1 ngày, rút giữ 20%, bỏ bước chụp ảnh chuyên nghiệp | Lớn |
| Đơn Mua trên sàn | Tự xác nhận 1 giờ; mốc hủy 1/24/48/72 giờ; phí 6% + 3.000đ và hoàn một phần | Trung bình |
| Return và GHN | Khai giá bắt buộc, ảnh đóng gói, video mở hàng, phân loại hư do vận chuyển, ghi trạng thái khiếu nại | Trung bình |
| Điểm uy tín | Cộng +2 sau 7 ngày, ngưỡng 80/50/20, sổ cái, khiếu nại | Trung bình |
| Hàng đợi Staff | Lease chỉ cho REVIEW, tối đa 5 task cho nhóm khác, bộ lọc, cảnh báo 24 giờ | Trung bình |
| Sản phẩm | Chỉnh sửa có bản chờ duyệt, snapshot giá và nội dung, tồn kho tự trừ/hoàn, bỏ TIFF, ảnh 3 đến 10 | Trung bình |

### 14.2 Jira hiện có (Sprint 5, người nhận Huy Nguyễn)

- SCRUM-540 seed và cấu hình; SCRUM-541 lịch sử duyệt; SCRUM-542 lease về OPEN, khóa Staff, summary, `GET staff-groups`; SCRUM-543 route AUCTION.
- SCRUM-552 task trả `consignment_id` (giữ nguyên V23); SCRUM-553 sinh task cho 4 nhóm Staff còn lại và thêm quyền mới; SCRUM-554 API Staff Đấu giá; SCRUM-555 API Staff Kho; SCRUM-556 API Staff Tài chính; SCRUM-557 API Staff Hỗ trợ; SCRUM-558 API thông báo cho Staff.
- Không tạo ticket cho `PUT /admin/staff-groups/{g}/policy` vì đã chốt ngoài MVP.

### 14.3 Ticket nên tạo thêm (chưa tạo, chờ xác nhận)

Các ticket sau chưa có trên Jira và nên đưa vào Sprint 6 trở đi: Auto-bid; giỏ nhiều Seller (nhiều ticket); đổi luồng Premium; mốc hủy đơn của Seller và tự xác nhận 1 giờ; Return và ghi nhận khiếu nại GHN; ngưỡng điểm uy tín và khiếu nại; cấu hình phí ký gửi theo bậc; phí Mua trên sàn 6% + 3.000đ; Winner bùng và tái đấu giá; chỉnh sửa sản phẩm có bản chờ duyệt; FE dashboard Staff nhiều nhóm.
