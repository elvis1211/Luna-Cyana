**Luna**

**ĐẶC TẢ NGHIỆP VỤ TỔNG HỢP**

Business Analysis Master Specification • v0.6

**BẢN CẬP NHẬT: CƠ CẤU STAFF · PHÂN QUYỀN · PHÂN CÔNG TASK · KHO PREMIUM · ĐỐI SOÁT**

Ngày phát hành: 07/11/2026   \|   Dùng cho: BA · PO · Backend · Frontend · QA · UI/UX · Staff · Admin

Phạm vi sản phẩm: Marketplace bán trực tiếp và đấu giá theo thời gian; ký gửi Online/Premium; thanh toán và fulfillment demo.

**NGUYÊN TẮC KẾ THỪA VÀ HIỆU LỰC**

Tài liệu này bảo toàn nguyên nội dung master v0.5 ngày 05/11/2026 như tài liệu nền. Phần cập nhật v0.6 nằm ở đầu và có ưu tiên áp dụng khi mâu thuẫn với bất kỳ ghi chú v0.5/v0.4/v0.3 nào. Phần v0.5 được lưu lại để truy vết lịch sử, KHÔNG mặc nhiên làm sống lại những quy tắc đã thay đổi.

Những vấn đề chưa được chủ dự án xác nhận được ghi nhãn \[ĐỀ XUẤT\] hoặc \[CẦN CHỐT\]; không tự cài đặt thành policy cố định. Những quyết định trước đó không bị thay đổi trong v0.6 vẫn có hiệu lực theo bảng Decision Register của v0.5.

| Nhãn | Ý nghĩa / cách sử dụng |
| :---- | :---- |
| \[CHỐT\] | Đã được xác nhận rõ; dùng làm baseline nghiệp vụ và test. |
| \[CHỐT MỘT PHẦN\] | Chốt nguyên tắc, chưa chốt một hoặc nhiều tham số, ngoại lệ hoặc cơ chế phê duyệt. |
| \[ĐỀ XUẤT\] | Khuyến nghị BA/kiến trúc, chưa phải yêu cầu triển khai bắt buộc. |
| \[CẦN CHỐT\] | Đang chờ chủ dự án ra quyết định, không được suy đoán. |
| \[KẾ THỪA\] | Giữ nguyên quy tắc đã chốt trong master v0.5 hoặc trao đổi trước đó. |

Lưu ý: Bản v0.5 đính sau phần cập nhật có thể còn thuật ngữ “Nexus” trong tư liệu lịch sử. Tên hệ thống đang sử dụng là Akatsuki; thông tin ghi trong phụ lục được đọc với quy tắc ưu tiên phiên bản ở trên.

**BẢNG QUY TẮC NGHIỆP VỤ HỢP NHẤT (BR REGISTER) V0.8**

> Nguồn: mục 11 của [Đặc tả nghiệp vụ tổng hợp v0.8](Luna_Cyana_V0.8.md) (21/11/2026). Bảng này có hiệu lực cao nhất và thay thế các quy tắc mâu thuẫn trong phần v0.6 và v0.5 bên dưới. Cột "Mục" trỏ về các mục của file `Luna_Cyana_V0.8.md`.

Bảng này gộp toàn bộ mã BR của v0.7 (kể cả nhóm mã bổ sung) và các mã mới của v0.8. **Giữ nguyên mã cũ** để truy vết; cột Trạng thái cho biết mỗi mã so với v0.7: **Giữ** (không đổi), **Đổi** (nội dung đã sửa, theo mục v0.8 ghi bên cạnh), **Đóng** (câu hỏi mở trong v0.7 đã chốt) hoặc **Mới**. Nội dung đầy đủ nằm ở mục được dẫn; khi có mâu thuẫn giữa bảng này và mục dẫn thì mục dẫn đúng.

**11.1 Tài khoản, vai trò, Staff và hàng đợi**

| Mã | Quy tắc | Mục | Trạng thái |
| --- | --- | --- | --- |
| BR-AUTH-01 | Đăng ký bắt buộc xác minh email | 2 | Giữ |
| BR-AUTH-02 | Mỗi mã OTP chỉ dùng một lần | 2 | Giữ |
| BR-AUTH-03 | Buyer và Seller tự đăng ký và xác minh | 2 | Giữ |
| BR-STA-01 | 4 vai trò: BUYER, SELLER, STAFF, ADMIN | 2 | Giữ |
| BR-STA-02 | Staff chia 5 nhóm chuyên môn | 9.1 | Giữ |
| BR-STA-03 | Vai trò chính và nhóm Staff tách biệt | 9.1 | Giữ |
| BR-STA-04 | Staff chỉ xem dữ liệu tác nghiệp cần thiết | 9 | Giữ |
| BR-STA-05 | Quyền hủy phiên: dưới 50 triệu Auction tự quyết, từ 50 triệu lên Admin | 6.8 | Đổi |
| BR-STA-06 | Quyền OUTBOUND.VIEW và liên quan | 9 | Giữ |
| BR-STA-07 | Admin chỉ xem ma trận quyền, không sửa qua giao diện/API trong MVP | 9.2 | Mới |
| BR-TASK-01 | Staff giữ nhiều nhiệm vụ: REVIEW không giới hạn, nhóm khác tối đa 5 | 9.3 | Đổi (v0.7: 1 task primary) |
| BR-TASK-02 | Lease 2 giờ chỉ cho REVIEW; nhóm khác không lease, 24 giờ không hoạt động cảnh báo Admin | 9.3 | Đổi |
| BR-TASK-03 | REVIEW được nhận nhiều nhiệm vụ cùng lúc | 9.3 | Đổi |
| BR-TASK-04 | Thứ tự queue theo SLA gần nhất, bằng nhau thì cũ hơn; 4 bộ lọc | 9.3 | Đóng |
| BR-TASK-05 | REVIEW duyệt sản phẩm để vào kho; tách task theo loại | 3 | Giữ |
| BR-TASK-06 | Support claim và xử lý ticket | 9.3 | Giữ |
| BR-TASK-07 | Staff mất quyền hoặc bị khóa thì thu hồi nhiệm vụ ngay | 9.1 | Giữ |
| BR-TASK-08 | Admin điều phối và gán lại nhiệm vụ | 9.3 | Giữ |
| BR-TASK-09 | SLA yêu cầu ký gửi AUCTION | 5.1 | Giữ |

**11.2 Danh mục, kho, sản phẩm và duyệt**

| Mã | Quy tắc | Mục | Trạng thái |
| --- | --- | --- | --- |
| BR-CAT-01 | 15 danh mục cố định | 2 | Giữ |
| BR-INV-01 | Hai kho Seller: bán trực tiếp và ký gửi đấu giá | 3 | Giữ |
| BR-INV-02 | Serial tùy chọn; nếu khai thì cần ít nhất 1 ảnh thấy rõ | 3 | Đổi |
| BR-INV-03 | Ảnh JPEG/PNG/WebP (bỏ TIFF), 3 đến 10 ảnh, mỗi ảnh tối đa 2MB; mô tả 25 đến 2000 ký tự | 3 | Đổi |
| BR-INV-04 | Hàng vào kho ký gửi phải khai tình trạng | 3, 5 | Giữ |
| BR-INV-05 | Kho vật lý Luna Cyana tách biệt kho ký gửi trên hệ thống | 3 | Giữ (đổi tên) |
| BR-INV-06 | Luồng Seller thêm vào kho ký gửi trước khi tạo yêu cầu | 3, 5 | Giữ |
| BR-INV-07 | Brand bắt buộc, chọn 1 trong 5 lựa chọn của danh mục hoặc "Khác", không nhập tự do (v0.8.1); Serial tùy chọn; luôn cần ảnh thấy rõ nhãn hiệu (kể cả "Khác"), khai Serial thì ảnh phải thấy rõ serial; không có khu chứng từ riêng | 3 | Đổi |
| BR-INV-08 | Một form Add Product cho 2 kho | 3 | Giữ |
| BR-INV-09 | Tồn kho tự trừ/hoàn: VNPAY giữ 15 phút rồi trừ, COD và Ví Luna Cyana trừ khi đặt; Buyer tự hủy đơn VNPAY đang chờ thì hoàn ngay (v0.8.2); hủy trước lấy hàng hoàn một lần; Return không tự hoàn; không giảm dưới số đang giữ | 4.4 | Mới |
| BR-MOD-01 | Mọi sản phẩm mới phải qua REVIEW | 3 | Giữ |
| BR-MOD-02 | REVIEW xử lý thêm mới và chỉnh sửa | 3 | Giữ |
| BR-MOD-03 | Hồ sơ không đạt có thể sửa và gửi lại | 3 | Giữ |
| BR-MOD-04 | Sửa giá tự do; sửa nội dung tạo bản chỉnh sửa chờ duyệt, bản cũ vẫn hiển thị; đơn giữ snapshot giá và nội dung; hàng ký gửi bị khóa khi có yêu cầu đang xử lý | 3 | Mới |

**11.3 Mua trên sàn, giỏ hàng, thanh toán**

| Mã | Quy tắc | Mục | Trạng thái |
| --- | --- | --- | --- |
| BR-CART-01 | Giỏ nhiều sản phẩm, nhiều Seller; tách đơn theo Seller; VNPAY thanh toán một lần, hoàn theo đơn; Ví Luna Cyana trừ và hoàn theo đơn (v0.8.2); COD theo đơn; không voucher trong MVP | 4.1 | Mới |
| BR-FP-01 | Đơn Mua trên sàn tự xác nhận sau 1 giờ nếu Seller không phản hồi | 4.3 | Đổi (v0.7: 30 phút) |
| BR-FP-02 | Phí 6% giá hàng + 3.000đ mỗi đơn, Seller trả; trả một phần hoàn 6% phần trả, giữ 3.000đ; hủy hoặc hoàn toàn bộ thì phí 0 | 4.6, 7.5 | Đổi |
| BR-SEL-01 | Seller từ chối trong 1 giờ đầu không phạt; hủy từ giờ 1 đến 24 không phạt nếu GHN chưa lấy; 24 đến 48 giờ trừ 10 điểm (trừ bất khả kháng); sau 48 giờ hết quyền hủy; cảnh báo 48 giờ, tự hủy 72 giờ trừ 20 điểm; lý do không bắt buộc | 4.3 | Mới |
| BR-RES-01 | VNPAY giữ hàng 15 phút khi checkout | 4.4 | Giữ |
| BR-RES-02 | Được thử lại thanh toán trên cùng đơn trong thời gian giữ | 4.4 | Giữ |
| BR-PAY-01 | Order và Payment lưu trạng thái riêng | 10.5 | Giữ |
| BR-PAY-02 | Huỷ hợp lệ đơn Mua trên sàn đã trả VNPAY Sandbox: hoàn vào ví Luna Cyana đúng một lần, không chuyển tiền ngân hàng; không tự bù bản ghi lịch sử chưa đối soát | Quyết định chủ task 26/11/2026, docs/QA_FIXES_20261127.md | Cập nhật |
| BR-COD-01 | COD: GHN thu rồi chuyển nền tảng, Finance đối soát theo vận đơn rồi mới PAID; GHN chậm hơn 7 ngày thì payout chờ; lệch thì sự cố; Buyer từ chối trừ 10 điểm | 7.4 | Mới |

**11.4 Ký gửi Online và Premium**

| Mã | Quy tắc | Mục | Trạng thái |
| --- | --- | --- | --- |
| BR-CON-01 | Online và Premium đều chỉ nhận sản phẩm đã được duyệt vào kho ký gửi | 5 | Giữ |
| BR-APP-01 | AUCTION thẩm định; Premium: Operations nhận hàng, tick checklist 4 mục, Auction kiểm tra trong 1 ngày làm việc, không có bước chụp ảnh chuyên nghiệp riêng | 5.4 | Đổi |
| BR-FEE-01 | Phí tính theo Giá trị thị trường thẩm định (3 bậc: dưới 5 triệu, 5 đến dưới 20 triệu, từ 20 triệu) | 5.2 | Đổi |
| BR-FEE-02 | Online và Premium đều có bước Seller thanh toán phí sau khi chấp nhận báo giá | 5.1 | Giữ |
| BR-FEE-03 | Mức phí cụ thể: Online 99.000/199.000/299.000đ; Premium 299.000/499.000/999.000đ; đã gồm thuế | 5.2 | Đóng |
| BR-FEE-05 | Phí ký gửi không hoàn khi UNSOLD; hoàn khi Winner bùng hoặc UNSOLD mà Seller từ chối tái đấu giá (một lần) | 5.2, 6.7 | Mới |
| BR-CON-02 | Rút dịch vụ: chưa thanh toán không phí; Premium đã trả phí: hàng chưa về kho hoàn 100%, đã về kho trước lịch giữ 20%, Seller trả phí gửi trả; Online đã trả phí, chưa xếp lịch: giữ 20%, hoàn 80% (bổ sung 22/11/2026); sau SCHEDULED không được rút | 5.5 | Đổi |
| BR-CON-03 | Đấu giá lại: Staff hỏi Seller; miễn phí một lần; từ lần hai tính phí | 6.7 | Đổi |
| BR-CON-04 | Đơn Premium gửi hàng về kho sau khi Seller chấp nhận và thanh toán | 5.4 | Giữ |
| BR-CON-05 | Phản hồi báo giá của Seller (chấp nhận, từ chối) | 5.1 | Giữ |
| BR-CON-06 | Online: định giá rồi Seller xác nhận; Premium thêm bước gửi hàng và kiểm tra | 5.3, 5.4 | Đổi |
| BR-APP-02 | Sai khác khi nhận hàng: điều chỉnh (hạng thấp hơn hoàn chênh lệch, cao hơn không thu thêm, Seller đồng ý lại), rút (giữ 20%) hoặc từ chối (không hoàn, Seller trả gửi trả, trừ 30 điểm) | 5.6 | Đổi |

**11.5 Đấu giá**

| Mã | Quy tắc | Mục | Trạng thái |
| --- | --- | --- | --- |
| BR-AUC-01 | Một phiên một lô; Reserve bắt buộc; Starting tối thiểu 100.000đ | 6.1 | Đổi |
| BR-DEP-01 | Cọc 10% Starting, làm tròn lên 10.000đ, bỏ sàn 5 triệu; cố định theo phiên, khóa một lần | 6.3 | Đổi |
| BR-DEP-02 | Làm tròn tiền cọc theo bội 10.000đ | 6.3 | Đóng |
| BR-BID-01 | Một bước giá cố định mỗi phiên, không thấp hơn 5% Starting | 6.2 | Đổi |
| BR-BID-02 | Anti-sniping: bid trong 10 phút cuối cộng 3 phút, không giới hạn số lần; Auto-bid cũng tính | 6.2 | Giữ (bổ sung Auto-bid) |
| BR-BID-03 | Mua ngay hiện suốt phiên, giá > Reserve, đóng phiên ngay, Winner trả trong 24 giờ, hoa hồng 6%, không cộng giờ | 6.5 | Đổi |
| BR-BID-04 | Auction chọn bước 5%, 10%, 15% hoặc tùy chỉnh | 6.2 | Giữ |
| BR-BID-05 | Auto-bid: Buyer nhập trần, hệ thống chỉ đặt đúng một bước trên đối thủ; trần đầu vào từ giá hiện tại cộng một bước (chưa có lượt đặt thì từ Starting); trần bí mật; chỉ tăng, không giảm; tắt bất cứ lúc; không vượt giá Mua ngay; chạy song song Manual Bid | 6.4 | Mới |
| BR-BID-06 | Hai trần bằng nhau thì người đến trước thắng theo giờ máy chủ; xử lý tuần tự; bid, thanh toán, Mua ngay đều idempotent | 6.4, 6.5 | Mới |
| BR-AUC-02 | Không đạt Reserve là UNSOLD, hoàn 100% cọc | 6.6 | Giữ |
| BR-AUC-03 | Winner có 24 giờ thanh toán phần còn lại | 6.6 | Giữ |
| BR-AUC-04 | Winner bùng: tịch thu 100% cọc chia 70% Seller 30% nền tảng, trừ 20 điểm, không mời bidder thứ hai, không kiểm tra thông đồng | 6.7 | Đổi |
| BR-AUC-05 | Lỗi cổng thanh toán hoặc hệ thống: Staff xác minh trước khi tịch thu cọc hoặc trừ điểm | 6.6 | Đóng |
| BR-AUC-06 | Hủy phiên có bid: hoàn 100% cọc, không phạt; không tạm dừng, đình chỉ, rút bid | 6.8 | Mới |
| BR-AUC-07 | Khách thấy chi tiết, giá, thời gian nhưng không thấy danh sách bid; người đã đăng nhập thấy bid ẩn danh; cập nhật trễ tối đa 3 giây | 6.9 | Mới |
| BR-FEE-04 | Hoa hồng đấu giá 6% giá chốt (hoặc giá Mua ngay); Return thành công hoàn 100% hoa hồng | 7.5 | Đổi |

**11.6 Vận chuyển, Return, tài chính và uy tín**

| Mã | Quy tắc | Mục | Trạng thái |
| --- | --- | --- | --- |
| BR-SHIP-01 | SLA giao đơn: Seller tạo vận đơn theo mốc 24, 48, 72 giờ; GHN không lấy sau 4 ngày thì Staff xử lý, Seller không bị phạt | 4.3, 7.1 | Đổi |
| BR-SHIP-02 | Khai giá bắt buộc bằng giá trị đơn, tự điền; ảnh đóng gói của Seller, video mở hàng của Buyer; GHN chịu trách nhiệm hư do vận chuyển; Seller tạm chịu | 7.3 | Mới |
| BR-CAN-01 | Buyer hủy được trước khi GHN lấy hàng; sau đó chỉ còn Return | 4.3, 7.1 | Đổi |
| BR-RET-01 | Return trong 7 ngày kể từ giao thành công; hàng đấu giá cũng 7 ngày, trả nguyên lô; Buyer bấm Đã nhận được hàng thì hoàn tất ngay và hết quyền Return, không bấm thì 7 ngày tự hoàn tất (v0.8.3) | 7.2 | Đổi |
| BR-RET-02 | Lý do Return hợp lệ: sai hàng, sai mô tả, hàng lỗi, thiếu, hư khi vận chuyển | 7.2 | Giữ |
| BR-RET-03 | Support thu thập bằng chứng và phân loại; Seller chịu phí gửi trả khi lý do hợp lệ; Buyer có 7 ngày gửi; không hoàn một phần mà giữ hàng | 7.2 | Đổi |
| BR-FIN-01 | Giữ tiền 7 ngày trước khi payout, hoặc đến khi Buyer xác nhận đã nhận hàng nếu sớm hơn (v0.8.3) | 7.6 | Đổi |
| BR-FIN-02 | Điều kiện payout: giao thành công, hết 7 ngày (hoặc Buyer đã xác nhận đã nhận hàng), không có Return đang xử lý; COD sau đối soát | 7.6 | Đổi (thêm COD) |
| BR-FIN-03 | Không áp dụng phê duyệt kép cho payout trong MVP; luôn audit | 7.6 | Giữ (ngoài MVP) |
| BR-FIN-04 | FINANCE đủ quyền có thể giải ngân một lần | 7.6 | Giữ |
| BR-REP-01 | Buyer và Seller có điểm uy tín độc lập; bắt đầu 100, trần 100, sàn 0; +2 mỗi đơn sau 7 ngày không Return (hoặc ngay khi Buyer xác nhận đã nhận hàng), tối đa 10 điểm mỗi ngày | 8.1 | Đổi |
| BR-REP-02 | Ngưỡng điểm: 80 đến 100 bình thường, 50 đến 79 cảnh báo, 20 đến 49 hạn chế tự động, dưới 20 khóa và báo Admin | 8.2 | Mới |
| BR-REP-03 | Admin mở khóa (đặt từ 20 trở lên) và điều chỉnh điểm; khiếu nại trong 7 ngày qua Support, Admin duyệt, đảo bút toán trong sổ cái | 8.4 | Mới |

**Tổng kết:** v0.7 có 69 mã; v0.8 giữ toàn bộ 69 mã (không xóa mã nào) và thêm 14 mã mới: BR-STA-07, BR-INV-09, BR-MOD-04, BR-CART-01, BR-SEL-01, BR-COD-01, BR-FEE-05, BR-BID-05, BR-BID-06, BR-AUC-06, BR-AUC-07, BR-SHIP-02, BR-REP-02, BR-REP-03. Tổng cộng 83 mã.

**PHẦN 0  \|  CẬP NHẬT NGHIỆP VỤ CÓ HIỆU LỰC V0.6**

**0.1. Lịch sử phiên bản**

| Phiên bản | Ngày | Phạm vi thay đổi |
| :---- | :---- | :---- |
| v0.3 | 02/11/2026 | Đặc tả tổng thể ban đầu: use case, state machine, acceptance criteria. |
| v0.4 | 03/11/2026 | Xác nhận đơn 30 phút, VNPAY reservation 15 phút, refund record demo. |
| v0.5 | 05/11/2026 | Hai kênh bán; ký gửi Online/Premium; tiền cọc/giá đấu; P0 business rules và các phần kế thừa. |
| v0.6 | 07/11/2026 | Cơ cấu 5 nhóm Staff, 7 nhóm chức năng, trách nhiệm kho/fulfillment, permission hủy phiên, cơ chế task và danh mục vấn đề cần chốt. |

**0.2. Decision Register — thay đổi và làm rõ so với v0.5**

| Mã | Trạng thái | Nội dung có hiệu lực / lưu ý |
| :---- | :---- | :---- |
| V06-STA-01 | \[CHỐT\] | Giữ 4 role truy cập chính BUYER, SELLER, STAFF, ADMIN; bên trong STAFF có 5 nhóm chuyên môn SUPPORT, REVIEW, AUCTION, OPERATIONS, FINANCE. |
| V06-STA-02 | \[CHỐT\] | 7 nhóm nghiệp vụ: CSKH; kiểm duyệt; ký gửi/đấu giá; dịch vụ Premium; quản lý kho; vận chuyển; tài chính/giải ngân. Gộp thành 5 nhóm Staff theo trách nhiệm. |
| V06-STA-03 | \[CHỐT\] | Phân quyền theo Permission Group và permission cụ thể; một nhân viên có thể được cấp nhiều nhóm, nhưng không đồng nghĩa được phép thao tác tất cả hồ sơ. |
| V06-STA-04 | \[CHỐT\] | Auction Staff có AUCTION\_CANCEL được hủy phiên vi phạm trong phạm vi ủy quyền; trường hợp vượt quyền chuyển Admin. Phải lưu lý do và bằng chứng. |
| V06-STA-05 | \[CHỐT MỘT PHẦN\] | Không tự ý sửa lịch sử bid, người thắng hoặc thông tin đã Seller xác nhận; chi tiết thẩm quyền duyệt lại khi thay đổi quan trọng cần cấu hình. |
| V06-STA-06 | \[CHỐT\] | Finance chịu trách nhiệm nghiệp vụ đối soát/giải ngân; Support/Auction/Operations không được tự giải ngân hoặc xác nhận thu tiền. |
| V06-TASK-01 | \[CHỐT MỘT PHẦN\] | Hàng đợi chung, một người xử lý chính cho một task tại một thời điểm; cơ chế nhận task phải chống trùng. FIFO/lease 2 giờ đã được bàn, nhưng phạm vi áp dụng và chính sách timeout cần cấu hình. |
| V06-TASK-02 | \[ĐỀ XUẤT\] | MVP mặc định mỗi Review Staff giữ tối đa 1 task IN\_PROGRESS; chưa có xác nhận cuối từ chủ dự án về giới hạn cứng. |
| V06-OPS-01 | \[CHỐT\] | Hai kho logic của Seller (bán trực tiếp/ký gửi) tách biệt với kho vật lý Akatsuki. Chỉ hàng Akatsuki thực nhận mới phát sinh nghiệp vụ vật lý của Operations. |
| V06-OPS-02 | \[CHỐT\] | Premium bao gồm tiếp nhận hàng thật, kiểm tra, chụp lại ảnh và biên tập mô tả chuyên nghiệp; sau thanh toán hợp lệ, Akatsuki hỗ trợ xuất kho và giao Buyer. |
| V06-OPS-03 | \[CHỐT\] | Operations có nghiệp vụ riêng: xuất trả Seller, xuất kho giao Buyer, nhận hàng Buyer hoàn trả, fulfillment và theo dõi vận chuyển. |
| V06-FIN-01 | \[KẾ THỪA\] | Giữ payout 7 ngày sau GHN giao thành công nếu không có tranh chấp/return đang xử lý. Với COD phải đối soát tiền thu hộ; sandbox chỉ ghi nhận hoàn/giải ngân mô phỏng. |
| V06-CASE-01 | \[ĐỀ XUẤT\] | Support tiếp nhận tranh chấp; Admin hoặc người có DISPUTE\_RESOLVE quyết định; Finance thực hiện hoàn tiền khi đủ điều kiện. Chưa có xác nhận cuối về phân cấp tranh chấp. |
| V06-CASE-02 | \[CẦN CHỐT\] | Dual approval: payout ≥50 triệu, điều chỉnh tồn kho ≥20 triệu hoặc hàng serial chỉ là ngưỡng đề xuất; chưa chốt. |
| V06-AUC-01 | \[CẦN CHỐT\] | Staff duyệt xong mở phiên ngay hay cho tùy chọn mở ngay/lên lịch? Chưa có lựa chọn cuối cùng; giữ lịch phiên hiện hành cho đến khi chốt. |

**0.3. Quyết định cũ được giữ nguyên và cần đọc đúng phiên bản**

| Chủ đề | Quy định đã thống nhất / diễn giải hiện hành |
| :---- | :---- |
| Bán hàng | Hai kho Seller độc lập; bán trực tiếp với giá và số lượng, kho ký gửi dùng cho đấu giá; không chuyển trực tiếp giữa hai kho. |
| Hàng hóa | 15 danh mục hệ thống; hình ảnh bước đầu tạo Item; Serial nếu có thì số lượng 1; mô tả bắt buộc, condition bắt buộc cho hàng ký gửi. |
| Ký gửi | Online thẩm định qua ảnh, Seller giữ hàng; Premium kiểm tra hàng thực tế và Akatsuki giữ hàng. Phí ký gửi tính theo giá trị thị trường thẩm định cuối. |
| Rút Premium | Rút sau kiểm định thực tế nhưng trước khi chấp nhận đề xuất giá cuối: chỉ thu phí kiểm tra đã công bố; mức tiền cụ thể chưa chốt. |
| Auction | Chỉ Manual Bid; Buy Now hợp lệ kết thúc phiên ngay; anti-sniping \+3 phút. Winner không trả tiền trong 24 giờ: đóng giao dịch, không trao quyền cho người trả giá thứ hai. |
| Cọc và vi phạm | Ký quỹ theo công thức đã chốt; bidder thua được hoàn. Người thắng không thanh toán: mất cọc, cảnh cáo và trừ uy tín; phần chia cọc mặc định Seller 70% / nền tảng 30%. |
| Đơn trực tiếp | Seller có 30 phút xác nhận, hệ thống auto-confirm; VNPAY giữ hàng 15 phút; SLA giao GHN 48/72 giờ; return 7 ngày và giữ payout 7 ngày. |
| Tài khoản | Bỏ eKYC tự động; yêu cầu hoàn chỉnh hồ sơ trước thao tác cần thông tin cá nhân. Giao diện hướng người dùng hoàn toàn tiếng Việt. |

**01\. CƠ CẤU STAFF VÀ NGUYÊN TẮC PHÂN QUYỀN**

**1.1. Năm loại Staff và bảy nhóm nghiệp vụ**

| Nhóm Staff | Nhóm nghiệp vụ | Trách nhiệm chính | Giới hạn hệ thống |
| :---- | :---- | :---- | :---- |
| SUPPORT | CSKH | Ticket, tư vấn, thu thập bằng chứng khiếu nại, chuyển xử lý | Không duyệt sản phẩm, sửa bid hoặc chuyển tiền. |
| REVIEW | Kiểm duyệt | Kiểm tra Seller, sản phẩm bán trực tiếp, hồ sơ ký gửi ban đầu | Không định giá cuối hoặc xuất kho vật lý. |
| AUCTION | Đấu giá \+ Premium | Định giá, gửi đề xuất, chụp/biên tập nội dung, tổ chức và theo dõi phiên | Không tự xác nhận đã nhận hàng, không chỉnh bid/kết quả. |
| OPERATIONS | Kho \+ Vận chuyển | Tiếp nhận, bảo quản, xuất trả Seller, giao Buyer, nhận return, tạo vận đơn | Không tự tạo giao dịch bán thành công/duyệt payout. |
| FINANCE | Tài chính | Đối soát VNPAY/COD, phí, hoàn cọc, refund, payout | Không tự sửa kết quả đấu giá hoặc trạng thái GHN. |

Phân quyền theo 3 lớp: (1) role STAFF cho quyền truy cập khu vực; (2) Staff Permission Groups cho chuyên môn; (3) permission hành động \+ phạm vi hồ sơ được giao. Không mặc định “được xem” tức “được duyệt”. API phải thực thi quyền độc lập với sidebar/UI.

**1.2. Nguyên tắc tách nhiệm vụ và bảo vệ dữ liệu**

•  Một nhân viên có thể thuộc nhiều nhóm chuyên môn nhưng mỗi thao tác vẫn phải kiểm tra permission, ownership/assignment và trạng thái nghiệp vụ.

•  Không cấp quyền xem toàn bộ doanh thu hoặc thông tin nhạy cảm chỉ vì có role STAFF; Finance chỉ xem dữ liệu tài chính được cấp, Admin có quyền giám sát theo phạm vi.

•  Mọi thao tác phê duyệt/từ chối, chỉnh giá quan trọng, hủy phiên, nhập/xuất kho, hoàn tiền, giải ngân phải lưu actor, thời gian, lý do, bằng chứng và dữ liệu trước/sau.

•  Các thao tác tài chính không được giả lập như chuyển tiền thật: trong MVP dùng các Refund Record/Payout Record với trạng thái mô phỏng, không tự động gọi API ngân hàng chuyển khoản.

•  Admin quản lý cấp/thu hồi permission và ngoại lệ; không phải người thực hiện mặc định mọi nghiệp vụ hằng ngày.

**1.3. Ma trận quyền ở cấp chức năng**

| Phân hệ / hành động | Support | Review | Auction | Operations | Finance |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Tiếp nhận ticket | Chính | Xem liên quan | Xem liên quan | Xem liên quan | Xem liên quan |
| Duyệt Seller / Item Direct Sale | — | Chính | — | — | — |
| Rà soát hồ sơ ký gửi ban đầu | — | Chính | Phối hợp | — | — |
| Thẩm định và đề xuất giá ký gửi | — | — | Chính | — | — |
| Ảnh, mô tả Premium | — | Phối hợp | Chính | Phối hợp | — |
| Lên lịch, kiểm tra phiên | — | Phối hợp | Chính | — | — |
| Hủy phiên vi phạm theo AUCTION\_CANCEL | — | — | Theo quyền | — | — |
| Tiếp nhận và kiểm kê hàng thật | — | — | Xem liên quan | Chính | — |
| Xuất trả Seller / xuất giao Buyer | — | — | Xem liên quan | Chính | Xem điều kiện |
| Nhận hàng trả từ Buyer | Phối hợp | — | Phối hợp | Chính | Phối hợp |
| GHN: đóng gói / vận đơn / bàn giao | Phối hợp | — | Phối hợp | Chính | Đối soát |
| Refund / payout theo giao dịch hợp lệ | Tiếp nhận | — | — | — | Chính |

**02\. QUẢN LÝ TASK, SHARED QUEUE VÀ CHUYỂN GIAO**

**2.1. Shared Queue / Task Assignment**

Trong cùng một nhóm (ví dụ 3 Review Staff), các nhân viên có quyền được nhìn thấy hàng đợi công việc chưa nhận. Khi một Staff nhận task, backend phải gán chính xác một primary assignee; các Staff còn lại có thể xem trạng thái hoặc người đang phụ trách nhưng không được đồng thời đưa quyết định cho cùng task.

| Trạng thái task | Ý nghĩa | Quyền thao tác |
| :---- | :---- | :---- |
| PENDING | Chờ được nhận từ hàng đợi | Người có permission và còn năng lực nhận việc có thể claim. |
| IN\_PROGRESS | Đang được một Staff giữ quyền xử lý | Chỉ assignee hiện hành được duyệt/từ chối; cần lease còn hợp lệ. |
| COMPLETED | Đã có kết quả nghiệp vụ | Không nhận lại; sửa sai qua flow điều chỉnh và audit. |
| RELEASED | Người nhận trả lại task | Task trở về queue kèm lịch sử và lý do nếu đã xử lý. |
| EXPIRED | Quyền xử lý hết hạn | Chờ cơ chế thu hồi/đưa về queue; không chấp nhận lệnh từ assignee cũ. |
| REASSIGNED | Được chuyển có kiểm soát | Chỉ điều phối có permission, lưu lý do/nhân viên trước/sau. |

Cơ chế tránh double claim phải thực hiện ở database transaction hoặc lệnh cập nhật có điều kiện; không chỉ dựa vào ẩn nút trên UI. Lease không phải khóa database kéo dài hàng giờ.

| Quy tắc | Mức xác nhận | Diễn giải |
| :---- | :---- | :---- |
| Tối đa 1 primary assignee/task | \[CHỐT MỘT PHẦN\] | Ngăn trùng người ra quyết định tại cùng thời điểm. |
| Review lease 2 giờ | \[CHỐT MỘT PHẦN\] | Thông số đã được bàn; thời điểm bắt đầu và xử lý task đang làm dở cần nêu trong cấu hình. |
| Mỗi Review Staff tối đa 1 task hoạt động | \[ĐỀ XUẤT\] | Hợp lý cho MVP, nhưng chưa được xác nhận là giới hạn chính thức. |
| Hàng đợi theo FIFO | \[ĐỀ XUẤT\] | Ưu tiên FIFO, điều phối có thể đẩy task khẩn khi quy tắc cho phép. |
| Admin / điều phối thu hồi task | \[ĐỀ XUẤT\] | Chỉ người có STAFF\_TASK\_REASSIGN, ghi lịch sử. |

**2.2. Mỗi hồ sơ có nhiều task, nhưng chỉ một người phụ trách chính ở mỗi bước**

Một hồ sơ ký gửi Premium có thể phát sinh Review Task, Preliminary Appraisal, Warehouse Receiving, Premium Photography, Final Appraisal, Fee Reconciliation, Auction Scheduling, Warehouse Release và Payout. Không khóa cả hồ sơ cho một nhân viên từ đầu đến cuối; chuyển giao từng task theo điều kiện hoàn tất giai đoạn.

**2.3. Nguyên tắc tác động khi task hết hạn**

•  Không được tự hoàn thành hoặc từ chối task chỉ vì lease hết hạn; quyết định nghiệp vụ phải là hành động hợp lệ có chứng cứ.

•  Nếu Staff đang lưu nháp, dữ liệu nháp phải được giữ hoặc báo rõ nguy cơ mất thay đổi; quyền phê duyệt được kiểm tra lại khi submit.

•  Khi chuyển giao, giữ liên kết hồ sơ gốc và lưu task history thay vì tạo bản sao Item/Consignment không cần thiết.

•  Người có quyền điều phối có thể thu hồi task; các hành động nhạy cảm đã chốt phải theo quy trình điều chỉnh riêng.

**03\. PHẠM VI NGHIỆP VỤ TỪNG STAFF TYPE**

**3.1. Support Staff**

Xử lý ticket, hướng dẫn account/onboarding, tra cứu đơn và phiên theo hồ sơ được giao, thu thập chứng cứ, đề xuất phương án hỗ trợ và chuyển cấp. Không có quyền tự kết luận tranh chấp tiền khi hai bên không thống nhất, không thực hiện refund, không chỉnh dữ liệu đấu giá.

**3.2. Review Staff**

Duyệt Seller, Item Direct Sale và hồ sơ sản phẩm ký gửi ban đầu, kiểm tra ảnh/serial/category/brand/condition và lý do từ chối. Có thể đề xuất điều chỉnh danh mục theo quyền và lưu audit. Review không thay thế nhiệm vụ Auction Appraiser.

**3.3. Auction Staff — Đấu giá và dịch vụ Premium**

Quản lý yêu cầu ký gửi Online/Premium; thẩm định sơ bộ và cuối; chụp ảnh lại, viết mô tả chuyên nghiệp cho Premium; gửi bảng giá/đề xuất; thực hiện quy trình Seller xác nhận và phối hợp Finance kiểm tra phí; xếp lịch và theo dõi phiên.

| Chức năng | Được phép | Giới hạn bắt buộc |
| :---- | :---- | :---- |
| Thẩm định giá | Tạo đề xuất giá thị trường, Starting/Reserve/Buy Now theo nghiệp vụ. | Giá đã Seller xác nhận không được tự ý thay đổi đơn phương. |
| Nội dung Premium | Chụp ảnh lại, chuẩn hóa mô tả, ghi tình trạng/khuyết điểm. | Phân biệt ảnh Seller cung cấp và ảnh Akatsuki chụp sau tiếp nhận. |
| Quản lý lịch | Thiết lập hoặc đề xuất lịch theo trạng thái. | Không tự ý thay đổi thông tin ảnh hưởng công bằng khi phiên đang ACTIVE. |
| Hủy/sửa phiên | Chỉnh trước khi bắt đầu trong phạm vi được cấp; trực tiếp hủy phiên vi phạm khi có AUCTION\_CANCEL; vượt quyền chuyển Admin. | Không sửa lịch sử bid, người thắng; hủy phải có lý do, bằng chứng và audit. Thông tin Seller đã chấp thuận cần duyệt lại theo quy trình. |

**3.4. Operations Staff — Kho và vận chuyển (bảng đã hiệu chỉnh)**

Quản lý hàng vật lý do Akatsuki nhận ký gửi, tránh nhầm với hai kho logic của Seller. Chịu trách nhiệm nhập – kiểm kê – lưu – xuất trả Seller, xuất giao Buyer, nhận hàng Buyer hoàn trả và quản lý logistics theo đơn hợp lệ.

| Phân hệ | Được phép | Giới hạn bắt buộc |
| :---- | :---- | :---- |
| Nhập kho | Xác nhận kiện nhận, mã hàng, số lượng, phụ kiện, tình trạng, ảnh và biên bản. | Không nhập khống, không tự thay đổi giá hoặc kết quả thẩm định. |
| Lưu kho | Gán vị trí, theo dõi tình trạng, kiểm kê và lập biên bản sai lệch. | Điều chỉnh tồn kho nhạy cảm phải qua kiểm soát/phê duyệt phù hợp. |
| Xuất trả Seller | Nhận lệnh trả hợp lệ, kiểm hàng, đóng gói, bàn giao. | Không trả khi hàng bị giữ hoặc nghĩa vụ phí chưa xử lý theo quy tắc. |
| Xuất kho giao Buyer | Xác nhận lệnh xuất kho, kiểm tra sản phẩm, đóng gói, tạo vận đơn, bàn giao GHN. | Chỉ xuất khi đơn đủ điều kiện fulfillment, không bị hold. |
| Tiếp nhận Buyer trả hàng | Nhận kiện trả, đối chiếu tình trạng, chụp ảnh, lập biên bản. | Không tự phê duyệt refund hoặc quyết định tranh chấp. |
| Fulfillment | Nhận lệnh sau thanh toán hợp lệ, chuẩn bị hàng, theo dõi tiến độ và tạo vận đơn. | Không tự tạo giao dịch bán thành công hoặc xuất hàng khi chưa đủ điều kiện. |
| Vận chuyển | Xem tracking, ghi nhận biên bản bàn giao, xử lý phát sinh logistics. | Không tự xác nhận Buyer đã trả tiền hoặc Finance đã nhận COD. |

Đối với Direct Sale và ký gửi Online, fulfillment mặc định do Seller thực hiện; Operations không được hiển thị mọi mặt hàng Seller như hàng tồn kho vật lý Akatsuki.

**3.5. Finance Staff — Đối soát, hoàn tiền và giải ngân**

Finance xử lý đối soát VNPAY sandbox, COD (khi có bằng chứng quyết toán), tiền cọc, phí dịch vụ Online/Premium, refund và payout. Không tự tạo khoản phải trả bằng cách sửa trực tiếp trạng thái Order/Auction/GHN.

| Quy trình | Được làm | Điều kiện bảo vệ |
| :---- | :---- | :---- |
| Đối soát thanh toán | Xác minh bằng chứng giao dịch và khoản thu hộ. | Không lấy “đã giao GHN” làm chứng cứ duy nhất đã nhận COD. |
| Ký quỹ | Ghi nhận hoàn, tịch thu và phân bổ theo kết quả hợp lệ. | Không tự thay đổi kết quả thắng/thua hoặc quy tắc chia tiền. |
| Hoàn tiền | Tạo/hoàn thành Refund Record mô phỏng theo quyết định hợp lệ. | Không refund hai lần; điều kiện hoàn hàng, tranh chấp phải đầy đủ. |
| Giải ngân Seller | Kiểm tra phí/hold/delivery, phê duyệt và ghi nhận Payout Record. | Giữ tiền 7 ngày sau giao thành công; nếu tranh chấp/return mở thì hold. |

**04\. LUỒNG CHUYỂN TASK XUYÊN BỘ PHẬN**

**4.1. Premium: từ nộp hồ sơ đến payout**

| Bước | Chủ trì | Điều kiện hoàn tất / bàn giao |
| :---- | :---- | :---- |
| 01\. Nộp hồ sơ | SELLER | Cung cấp ảnh/thông tin ban đầu; gửi yêu cầu Premium. |
| 02\. Kiểm duyệt ban đầu | REVIEW | Hồ sơ hợp lệ; chuyển Auction thẩm định sơ bộ. |
| 03\. Định giá sơ bộ | AUCTION | Gửi hướng dẫn Seller chuyển hàng, chưa phải mức giá cuối. |
| 04\. Nhận và kiểm tra hàng | OPERATIONS | Biên nhận, ảnh, phụ kiện, condition, vị trí kho; chuyển bản ghi thực nhận cho Auction. |
| 05\. Chụp ảnh/mô tả/định giá cuối | AUCTION | Hồ sơ nội dung chuyên nghiệp và đề xuất giá/phí chính thức. |
| 06\. Seller đồng ý | SELLER | Xác nhận đề xuất cuối; nếu rút đúng điều kiện chỉ thu phí kiểm tra công bố. |
| 07\. Đối soát phí Premium | FINANCE | Xác nhận đã thanh toán phí dịch vụ hợp lệ trước khi lên lịch. |
| 08\. Lên lịch và tổ chức | AUCTION | Phiên hợp lệ; hệ thống chốt kết quả thắng theo trạng thái. |
| 09\. Đối soát tiền người thắng | FINANCE / SYSTEM | Buyer thanh toán hợp lệ; tạo điều kiện để sinh lệnh fulfillment. |
| 10\. Xuất và giao Buyer | OPERATIONS | Đóng gói, GHN tracking, bằng chứng bàn giao/giao thành công. |
| 11\. Giữ tiền & giải ngân | FINANCE / SYSTEM | Đủ 7 ngày, không tranh chấp/return hold, đã đối soát tiền cần thiết. |

Nếu Seller rút hàng hoặc phiên không bán được, luồng xuất trả Seller phải có lệnh hợp lệ, tình trạng phí rõ ràng, biên bản và tracking. Không mặc định hàng được trả ngay trong mọi trạng thái.

**4.2. Phân biệt ba luồng kho vật lý**

•  Xuất giao Buyer: chỉ sau khi kết thúc phiên và xác nhận thanh toán hợp lệ, không xuất khi phiên đang diễn ra hoặc người thắng chưa trả tiền.

•  Xuất trả Seller: khi yêu cầu rút/kết thúc dịch vụ hợp lệ, đã đối chiếu phí và tình trạng hold.

•  Nhận hàng Buyer hoàn trả: gắn với Return Request hợp lệ, đối chiếu hàng và lập chứng cứ; Operations không được tự phê duyệt hoàn tiền.

**4.3. Hủy/sửa phiên: ranh giới quyền**

| Trạng thái phiên | Auction Staff | Hạn chế / người có thẩm quyền |
| :---- | :---- | :---- |
| DRAFT | Được chuẩn bị và sửa thông tin trong hồ sơ thuộc quyền. | Tuân thủ quyền sửa, audit thay đổi quan trọng. |
| PENDING\_REVIEW | Đánh giá, yêu cầu bổ sung hoặc quyết định nếu có permission. | Không bypass quy trình Staff review. |
| SCHEDULED | Quản lý lịch; thay đổi nhạy cảm phải có kiểm soát và thông báo. | Không đơn phương sửa điều kiện Seller đã chốt. |
| ACTIVE | Giám sát và có thể hủy phiên vi phạm với AUCTION\_CANCEL. | Không sửa bid/kết quả; vượt quyền phải chuyển Admin. |
| ENDED | Xem kết quả, xử lý hậu đấu giá. | Không đổi winner trực tiếp; winner không trả tiền không chuyển bidder kế tiếp. |
| CANCELLED | Truy xuất quyết định/bằng chứng và hậu quả liên quan. | Không tự khôi phục phiên bằng thao tác thường. |

**05\. TRIỂN KHAI KỸ THUẬT — RÀNG BUỘC NGHIỆP VỤ**

**5.1. Permission minh họa (không phải xác nhận đã code)**

Các tên permission sau là đề xuất để map vào API; khi triển khai phải kiểm tra schema/quyền có sẵn và chỉ bổ sung phần thiếu:

•  SUPPORT\_TICKET\_VIEW / SUPPORT\_TICKET\_CLAIM / SUPPORT\_TICKET\_ESCALATE

•  SELLER\_REVIEW\_APPROVE / PRODUCT\_REVIEW\_APPROVE / PRODUCT\_REVIEW\_REJECT

•  CONSIGNMENT\_APPRAISE / PREMIUM\_CONTENT\_EDIT / AUCTION\_SCHEDULE\_MANAGE / AUCTION\_CANCEL

•  WAREHOUSE\_RECEIVE / WAREHOUSE\_RELEASE\_TO\_SELLER / WAREHOUSE\_RELEASE\_TO\_BUYER / WAREHOUSE\_RETURN\_RECEIVE / SHIPMENT\_CREATE

•  PAYMENT\_RECONCILE / REFUND\_EXECUTE / PAYOUT\_VIEW / PAYOUT\_APPROVE / PAYOUT\_EXECUTE

•  STAFF\_TASK\_REASSIGN / STAFF\_PERMISSION\_MANAGE / AUDIT\_LOG\_VIEW

**5.2. Yêu cầu dữ liệu và đồng bộ**

| Thực thể/khối dữ liệu | Yêu cầu tối thiểu |
| :---- | :---- |
| Role & Permission | Quản lý membership trong Staff Type, permissions từng hành động và scope; hỗ trợ cấp/thu hồi quyền. |
| Task Queue | Task ID, loại task, object\_ref, assignee, trạng thái, timestamp, lease, lịch sử nhận/trả/chuyển. |
| Consignment & Appraisal | Mode Online/Premium, preliminary/final valuation, đề xuất version, Seller consent, phí dịch vụ. |
| Warehouse | Receipt, condition evidence, kho/vị trí, inbound/outbound, return from Buyer, stock movements. |
| Shipping | Lệnh fulfillment hợp lệ, vận đơn, người bàn giao, dấu thời gian và bằng chứng GHN. |
| Payments | Payment, deposit, COD reconciliation, refund record, payout record, hold reason/status. |
| Audit | Actor, resource, action, before/after, reason, evidence, approved\_by nếu có. |

Tất cả thuộc mục thiết kế logic. Không yêu cầu Coding Agent tạo database mới/tạm, không tự seed/reset dữ liệu. Cần đối chiếu PostgreSQL Akatsuki hiện có và đặt migration/code/test đúng cấu trúc dự án; chỉ thay đổi schema có kiểm soát và đúng phạm vi yêu cầu.

**5.3. Acceptance Criteria bổ sung cho v0.6**

| Mã | Tình huống kiểm thử | Kết quả mong đợi |
| :---- | :---- | :---- |
| AC-STA-01 | Hai Review Staff claim cùng task tại cùng thời điểm. | Chỉ một tài khoản claim thành công; còn lại báo task đã nhận. |
| AC-STA-02 | Staff không có permission truy cập API hủy phiên. | Bị từ chối, không thay đổi trạng thái phiên. |
| AC-STA-03 | Auction Staff có AUCTION\_CANCEL hủy ACTIVE do vi phạm đúng thẩm quyền. | Lưu lý do/bằng chứng/audit; hậu quả ký quỹ theo policy. |
| AC-STA-04 | Auction Staff cố tự sửa bid hoặc winner. | Bị từ chối; giữ nguyên kết quả hệ thống. |
| AC-STA-05 | Operations xuất Premium khi chưa thanh toán hợp lệ. | Không có lệnh xuất hợp lệ; thao tác bị chặn. |
| AC-STA-06 | Operations nhận hàng Buyer trả lại. | Ghi biên bản/condition, không tự refund. |
| AC-STA-07 | Seller rút Premium sau physical inspection nhưng trước final consent. | Chỉ tính phí kiểm định đã công bố, không thu phần phí Premium còn lại. |
| AC-STA-08 | Finance tạo payout trước 7 ngày hoặc có dispute hold. | Bị chặn và lưu lý do. |
| AC-STA-09 | COD giao thành công nhưng chưa đối soát được tiền. | Không kết luận có thể giải ngân chỉ từ GHN delivered. |
| AC-STA-10 | Staff có quyền Review \+ Auction cùng lúc. | Sidebar có module tương ứng; vẫn phải qua assigned task và checks. |
| AC-STA-11 | Staff mất lease rồi bấm duyệt. | Backend chặn quyết định quá hạn, tránh ghi đè người nhận sau. |
| AC-STA-12 | Buyer thắng phiên và chưa thanh toán đủ trong 24 giờ. | Đóng giao dịch, chế tài theo policy; không chuyển quyền cho bidder kế tiếp. |

**06\. CÁC VẤN ĐỀ CẦN XÁC NHẬN TRƯỚC KHI HARD-CODE**

| Mức | Vấn đề | Hiện trạng / phương án đang đề xuất |
| :---- | :---- | :---- |
| CAO | Ai quyết định tranh chấp/Refund khi hai bên không đồng thuận? | \[ĐỀ XUẤT\] Support thu thập; Admin/DISPUTE\_RESOLVE quyết định; Finance hoàn tiền. Chưa có quyết định cuối. |
| CAO | Hành động nào cần phê duyệt 2 người và ngưỡng bao nhiêu? | \[CẦN CHỐT\] Payout ≥50 triệu; điều chỉnh tồn kho ≥20 triệu hoặc có serial là đề xuất, chưa chốt. |
| CAO | Review Staff có được giữ hơn 1 task không? | \[ĐỀ XUẤT\] MVP 1 task IN\_PROGRESS/người; 2 giờ lease đã được bàn nhưng quy tắc release/extend cần xác định. |
| CAO | Duyệt phiên xong mở ngay hay bắt buộc/cho phép lên lịch? | \[CẦN CHỐT\] Mở ngay / lên lịch / kết hợp. Không được tự thay đổi quy tắc hiện hành. |
| CAO | Bồi thường nếu hàng Premium thất lạc hoặc hư hỏng trong kho? | \[CẦN CHỐT\] Biên bản nhận/giám định là bắt buộc về vận hành; trách nhiệm pháp lý, mức bồi thường chưa chốt. |
| CAO | Ai nhận khoản COD trong quy trình thực và thời điểm được coi là đã đối soát? | \[CẦN CHỐT\] Chỉ ghi nhận payout khi điều kiện quyết toán hợp lệ; chi tiết settlement còn thiếu. |
| TRUNG BÌNH | Thời hạn phản hồi tranh chấp, SLA Support, ai chịu phí vận chuyển trả hàng? | \[CẦN CHỐT\] Cần policy riêng, không suy đoán. |
| TRUNG BÌNH | Khi sửa proposal giá đã Seller chấp thuận, cần chữ ký/phê duyệt lại thế nào? | \[CHỐT MỘT PHẦN\] Không đơn phương thay đổi; trình tự phê duyệt/hiệu lực còn thiếu. |
| TRUNG BÌNH | Ngưỡng, thời lượng đấu giá tối thiểu/tối đa, lịch trước bao nhiêu ngày? | \[ĐỀ XUẤT\] 1 giờ–7 ngày và lên lịch trước tối đa 30 ngày; không phải thông số đã chốt. |

**07\. HƯỚNG DẪN SỬ DỤNG MASTER V0.6**

•  Khi viết task/API/UI/test: đọc phần cập nhật v0.6 ở đầu trước, sau đó đọc Phần I v0.5 và Phần II lịch sử v0.3 theo thứ tự kế thừa.

•  Mục \[CHỐT\] mới chỉ có hiệu lực với phạm vi xác nhận rõ; các giả định kỹ thuật phải được ghi \[ĐỀ XUẤT\], không lẫn với Business Rule đã chốt.

•  Các vấn đề 3 mức “Cao” về tranh chấp, dual approval và giới hạn task được liệt kê để tiếp tục quyết định, không tự hard-code vì trước đó mới là đề xuất của BA.

•  Khi cập nhật phiên bản kế tiếp, bổ sung Decision ID, ngày xác nhận, ảnh hưởng data/API/UI/test và lưu bảng đối chiếu thay vì xóa nội dung lịch sử.

**HẾT PHẦN CẬP NHẬT V0.6 — SAU ĐÂY LÀ TOÀN BỘ MASTER V0.5 ĐƯỢC BẢO TOÀN ĐỂ TRUY VẾT**

**AKATSUKI / NEXUS**

**ĐẶC TẢ NGHIỆP VỤ TỔNG HỢP**

Business Requirements & Operational Rules • Master Specification v0.5

Ngày cập nhật: 05/11/2026  \|  Phạm vi: Marketplace bán trực tiếp & ký gửi đấu giá

Tài liệu làm việc dành cho BA · PO · Developer · QA · UI/UX · Staff · Admin

**MỤC ĐÍCH PHÁT HÀNH**

Hợp nhất quyết định nghiệp vụ đã được thảo luận đến 05/11/2026, bao gồm P0 từ v0.4 và luồng ký gửi Online/Premium, Staff thẩm định, biểu phí dựa trên giá thị trường cuối, xử lý winner không thanh toán, danh mục sản phẩm, phạm vi dữ liệu và các tình huống ngoại lệ. Nội dung v0.3 được giữ nguyên văn đầy đủ ở cuối tài liệu để kiểm chứng, không bị cắt bỏ hoặc thay thế âm thầm.

**LƯU Ý PHẠM VI**

Đây là tài liệu yêu cầu nghiệp vụ, KHÔNG phải báo cáo chứng nhận chức năng đã được code/kiểm thử. Các giá trị chưa có quyết định xác thực được đánh dấu \[CẦN CHỐT\] hoặc \[ĐỀ XUẤT\]. Tên API, bảng dữ liệu và enum chỉ mang tính hợp đồng kỹ thuật tham chiếu cho đến khi đối chiếu repository.

**QUY TẮC ƯU TIÊN PHIÊN BẢN**

Trong trường hợp mâu thuẫn: (1) quyết định \[CHỐT\] trong phần cập nhật v0.5 \> (2) quyết định \[CHỐT\] trong v0.4 ngày 03/11 \> (3) nội dung v0.3 lưu trữ. Không tự ý nâng nội dung \[ĐỀ XUẤT\] thành \[CHỐT\].

PHẦN I  \|  BẢN CẬP NHẬT CÓ HIỆU LỰC V0.5

**00\. KIỂM SOÁT TÀI LIỆU & PHƯƠNG PHÁP KẾ THỪA**

| Thuộc tính | Giá trị |
| :---- | :---- |
| Mã tài liệu | AKT-NEX-BA-MASTER-005 |
| Tên | Đặc tả nghiệp vụ tổng hợp – v0.5 |
| Phiên bản/ngày | v0.5 / 05-11-2026 |
| Trạng thái | Working baseline — cần xác nhận những mục gắn \[CẦN CHỐT\] |
| Tên sản phẩm | Akatsuki (tên thương hiệu đang dùng); Nexus được duy trì trong tư liệu và các tham chiếu cũ |
| Phạm vi | Việt Nam; hai kênh giao dịch: Bày bán giá cố định và Ký gửi đấu giá |
| Nguồn kế thừa | Bản đặc tả siêu chi tiết v0.3 ngày 02/11; master v0.4 ngày 03/11; API/Business Rule Catalog Akatsuki ngày 04/11; quyết định nghiệp vụ trong hội thoại 03–05/11 |
| Ngôn ngữ giao diện | 100% tiếng Việt; từ tiếng Anh chỉ dùng để map kỹ thuật |
| Độc giả | BA, Product Owner, Backend, Frontend, Tester, Staff/CSKH, Admin |
| Phân kỳ | MVP; không tự suy diễn các chức năng production ngoài phạm vi |

**0.1. Lịch sử phát hành**

| Bản | Ngày | Thay đổi chính | Tính kế thừa |
| :---- | :---- | :---- | :---- |
| v0.3 | 02/11/2026 | 35 mục; Use Cases; Business Rules; Data Dictionary; State Transitions; Acceptance Criteria | BẢO TOÀN nguyên văn trong Phần II |
| v0.4 | 03/11/2026 | Auto-confirm 30 phút; VNPAY Reservation 15 phút; Refund Record mô phỏng; P0 acceptance tests | Đưa vào Phần I và áp dụng thay ghi chú cũ |
| v0.5 | 05/11/2026 | Ký gửi Online/Premium; định giá; phí; không chuyển bidder 2; danh mục 15 loại; ma trận quyền bảo mật; điều kiện kiểm duyệt và test mở rộng | Phần bổ sung có hiệu lực; các khoảng trống minh bạch |

**0.2. Phương pháp đọc và độ tin cậy**

| Nhãn | Định nghĩa | Cách áp dụng |
| :---- | :---- | :---- |
| \[CHỐT\] | Được chủ dự án xác nhận rõ trong trao đổi nghiệp vụ | Dùng làm baseline cho task, API contract và kiểm thử |
|  \[CHỐT MỘT PHẦN\] | Chốt nguyên tắc, còn thiếu chi tiết cấu hình/ngoại lệ | Chỉ phần đã xác nhận là bắt buộc |
| \[ĐỀ XUẤT\] | Phương án BA/kiến trúc đề nghị | Không hardcode khi chưa được duyệt |
| \[CẦN CHỐT\] | Vấn đề thiếu dữ liệu hoặc có xung đột nguồn | Giữ mở và nêu owner, tác động, lựa chọn |
| \[NGOÀI MVP\] | Chưa thuộc phạm vi triển khai hiện tại | Không tự kéo vào sprint |

Nguyên tắc bảo toàn: v0.3 nằm nguyên vẹn ở Phần II. Khi gặp mâu thuẫn nội dung cũ, dùng bảng ánh xạ thay thế ở mục 0.4 và Decision Register v0.5, KHÔNG xóa lịch sử nhằm giữ khả năng audit.

**0.3. Mục lục phần cập nhật v0.5**

| Mục | Nội dung |
| :---- | :---- |
| 00 | Kiểm soát tài liệu & kế thừa |
| 01 | Decision Register |
| 02 | Ranh giới vai trò và bảo vệ dữ liệu |
| 03 | Danh mục, Item và hai kho |
| 04 | Ký gửi Online và Premium |
| 05 | Thẩm định giá, giá phiên và biểu phí |
| 06 | Kiểm duyệt và xếp lịch đấu giá |
| 07 | Bidding, cọc và xử lý chốt phiên |
| 08 | Checkout, Order, VNPAY và COD |
| 09 | Giao hàng, hủy, đổi trả, hoàn tiền và giải ngân |
| 10 | Dashboard, thông báo và UI |
| 11 | Mô hình trạng thái và nguyên tắc bất biến |
| 12 | Use Cases bổ sung |
| 13 | Acceptance Criteria tổng hợp |
| 14 | Data Dictionary & API traceability |
| 15 | Open Decisions, rủi ro và bàn giao |

**0.4. Bảng thay thế / sửa thông tin lịch sử**

| Nguồn cũ | Trạng thái v0.5 | Quy tắc có hiệu lực |
| :---- | :---- | :---- |
| v0.3 / FP-05 | THAY THẾ | 30 phút Seller xác nhận đơn; nếu không hành động, hệ thống tự xác nhận \[CHỐT\]. |
| v0.3 / FP-06 | THAY THẾ | Reservation VNPAY 15 phút, gắn Buyer \+ Order, cho retry không gia hạn \[CHỐT\]. |
| v0.3 / PAY-05 | THAY THẾ | VNPAY Sandbox hoàn tiền bằng Refund Record trong DB \[CHỐT\]. |
| v0.3 / AUC-05 | THAY THẾ | Seller đồng ý giá/phí cuối trước khi đóng phí và Staff xếp lịch \[CHỐT\]. |
| v0.3 / AUC-07 | LÀM RÕ | Online và Premium; cơ sở phí là giá thị trường Staff đánh giá cuối; số tiền chi tiết cần xác minh. |
| v0.3 / DEP-10 | THAY THẾ | Winner lỗi không thanh toán trong 24h: đóng không hoàn tất, KHÔNG chuyển bidder thứ hai \[CHỐT\]. |
| Tư liệu kỹ thuật cũ / Auto Bid | GIỮ NGOÀI MVP | Chỉ Manual Bid; không thêm Proxy/Auto Bid vào UI hay API MVP. |
| V0.3 / mô tả min-max | LÀM RÕ | Bán trực tiếp: mô tả 25–250 ký tự (theo business rule catalog mới). |
| Ký gửi “trực tiếp” trong v0.3 | ĐỔI THUẬT NGỮ | Dùng Online/Premium trong UI; “ký gửi vật lý” được vận hành dưới gói Premium. |

**01\. DECISION REGISTER — CÁC QUY TẮC CÓ HIỆU LỰC**

| Mã | P | Tình trạng | Nội dung quyết định / vấn đề | Ảnh hưởng |
| :---- | :---- | :---- | :---- | :---- |
| DEC-05-01 | P0 | \[CHỐT\] | Fixed-price: Seller xác nhận hoặc từ chối trong 30 phút; timeout tự xác nhận | Order, scheduler, audit |
| DEC-05-02 | P0 | \[CHỐT\] | VNPAY Checkout giữ stock 15 phút cho Buyer \+ Order/Checkout; retry không gia hạn | Stock, Payment |
| DEC-05-03 | P0 | \[CHỐT\] | Refund thanh toán Sandbox bằng Refund Record, không chuyển hoàn tiền thật | Refund |
| DEC-05-04 | P0 | \[CHỐT\] | Ký gửi Online: Seller giữ hàng; Premium: nhận hàng vật lý để kiểm định | Consignment |
| DEC-05-05 | P0 | \[CHỐT\] | Premium: định giá sơ bộ qua ảnh trước khi nhận hàng; kiểm định trực tiếp rồi chốt giá | Appraisal |
| DEC-05-06 | P0 | \[CHỐT\] | Giá trị thị trường cuối do Staff đánh giá là cơ sở phân tầng phí dịch vụ | Fee |
| DEC-05-07 | P0 | \[CHỐT\] | Seller chấp nhận giá/phí và thanh toán dịch vụ trước khi Staff xếp lịch | Auction schedule |
| DEC-05-08 | P0 | \[CHỐT\] | Premium rút sau kiểm định trước khi xác nhận giá: chỉ phí kiểm định đã công bố | Withdrawal |
| DEC-05-09 | P0 | \[CHỐT\] | Winner lỗi không thanh toán trong 24 giờ: đóng giao dịch không hoàn tất, không mời bidder khác | Auction outcome |
| DEC-05-10 | P0 | \[CHỐT\] | Manual Bid; Reserve bắt buộc; Buy Now tùy chọn, hợp lệ thì đóng Lot ngay | Auction |
| DEC-05-11 | P1 | \[CHỐT\] | Danh mục chung 15 nhóm do Admin quản lý, Seller chọn, Staff duyệt phù hợp | Category |
| DEC-05-12 | P1 | \[CHỐT\] | Hai kho độc lập, không tự chuyển kho; ngoại lệ yêu cầu Staff chấp thuận | Inventory |
| DEC-05-13 | P1 | \[CHỐT\] | Tất cả sản phẩm trước khi giao dịch phải qua Staff kiểm duyệt | Moderation |
| DEC-05-14 | P1 | \[CHỐT\] | Bộ quy tắc 10% cọc, 24 giờ thanh toán, phạt \-20 điểm, chia 70/30 khi lỗi Buyer | Wallet, reputation |
| DEC-05-15 | P1 | \[CHỐT\] | 7 ngày khiếu nại sau GHN giao; pending claim chặn giải ngân | Return, settlement |
| DEC-05-16 | P1 | \[CHỐT MỘT PHẦN\] | Staff chỉ xem dữ liệu tác nghiệp theo quyền, không mặc nhiên được xem doanh thu toàn sàn | Access |
| DEC-05-17 | P1 | \[CẦN CHỐT\] | Bảng giá Online/Premium theo tier và số tiền kiểm định chính xác | Fee schedule |
| DEC-05-18 | P1 | \[CẦN CHỐT\] | Ngưỡng 5 triệu và làm tròn 1 triệu cho cọc bị xung đột ghi nhận cũ | Deposit clarification |
| DEC-05-19 | P2 | \[CẦN CHỐT\] | Trần số lần anti-snipe; quy tắc đổi/hoàn phí sau Seller đã thanh toán | Auction policy |
| DEC-05-20 | P1 | \[CẦN CHỐT\] | Chi phí vận chuyển hoàn Premium, délai trả hàng và ai chịu phí | Return logistics |

**Phạm vi ưu tiên**

P0: sai logic tiền, stock, kết quả đấu giá hoặc tạo chuyển trạng thái trái phép. P1: quyền truy cập, thẩm định, duyệt và các ngoại lệ vận hành. P2: cải tiến UI / dữ liệu phụ trợ. Mức P không nói rằng tính năng đã được xây dựng.

**02\. ACTOR, QUYỀN HẠN VÀ BẢO VỆ THÔNG TIN**

**2.1. Actor và phạm vi dữ liệu**

| Actor | Có thể thực hiện | Không được mặc định truy cập |
| :---- | :---- | :---- |
| Guest | Duyệt sản phẩm/phiên hợp lệ đang công khai; đăng ký tài khoản | Thông tin nhận hàng; giao dịch, ví, thông tin định danh |
| Buyer | Mua hàng, thanh toán, đấu giá, wishlist, đơn và ví của chính mình | Danh tính/địa chỉ cá nhân của bidder khác; ví Seller khác |
| Seller | Quản lý hai kho, hồ sơ ký gửi, đơn và doanh thu thuộc quyền sở hữu | Dữ liệu nhạy cảm Buyer ngoài phần cần để giao hàng; doanh thu Seller khác |
| Staff / Moderator | Hồ sơ đang phân công, thẩm định, kiểm duyệt, xử lý giao vận/vi phạm trong phạm vi tác nghiệp | Báo cáo doanh thu toàn sàn, chỉnh role, truy cập đại trà dữ liệu nhạy cảm |
| CSKH | Xem chứng cứ, xử lý yêu cầu hủy/trả hàng và tranh chấp được giao | Truy cập số dư tổng sàn hoặc tự ý đổi kết quả đấu giá |
| Admin | Cấu hình, role, category, báo cáo vận hành và tài chính có quyền phù hợp | Không dùng quyền để bỏ qua audit log; không xem dữ liệu ngoài nhu cầu xử lý |
| System / Provider | OTP, scheduler, webhook VNPAY/GHN, stock, ledger | Không nhận thông tin cá nhân vượt hợp đồng tích hợp |

**2.2. Nguyên tắc ẩn danh và phân tách quyền**

•  Paddle / bidder mã ẩn danh được hiển thị ở lịch sử đấu giá công khai; không công khai email, số điện thoại, số giấy tờ, địa chỉ giao hàng. Mã Paddle chỉ là định danh hiển thị.

•  Buyer và Seller không được xem thông tin danh tính của nhau một cách không cần thiết trước khi có giao dịch hợp lệ; dữ liệu giao hàng chỉ cấp cho bên chịu trách nhiệm fulfillment theo quyền tối thiểu. \[ĐỀ XUẤT MỨC HIỂN THỊ, cần chốt trường cụ thể\]

•  Staff được xem hồ sơ cần xử lý qua phân công/queue; quyền xem và quyền quyết định tài chính hoặc điểm uy tín phải tách biệt.

•  Mọi API truy cập dữ liệu cá nhân phải kiểm tra owner từ token và quan hệ giao dịch, không tin buyerId/sellerId gửi từ frontend.

•  Thay đổi giá, role, phí, trạng thái đã chốt, hoàn cọc, refund, hủy phiên và cưỡng chế phải được ghi audit với actor, thời gian, lý do, bản ghi trước/sau.

•  Staff dashboard ưu tiên KPI vận hành: hồ sơ chờ duyệt, ký gửi cần kiểm định, phiên sắp chạy, yêu cầu hủy/hoàn, trường hợp trễ hạn; báo cáo doanh thu toàn hệ thống chỉ Admin hoặc role được ủy quyền.

**2.3. Ma trận phân quyền ở mức hành động**

| Nghiệp vụ | Buyer | Seller | Staff | Admin |
| :---- | :---- | :---- | :---- | :---- |
| Tạo sản phẩm | — | Tự sở hữu | — | Theo quyền hỗ trợ |
| Duyệt sản phẩm | — | — | Duyệt hồ sơ phân công | Cấu hình / giám sát |
| Định giá cuối ký gửi | — | Xem/đồng ý | Thực hiện | Giám sát / quyền đặc biệt |
| Thanh toán phí dịch vụ | — | Chủ hồ sơ | Chỉ xác minh | Theo vai trò |
| Xếp lịch Auction | — | Chỉ xem lịch | Có quyền | Cấu hình quy tắc |
| Bid / Buy Now | Tài khoản đủ điều kiện | Nếu đóng vai Buyer theo policy | Không mặc định | Không mặc định |
| Hủy phiên có hoàn cọc | — | Đề nghị | Thao tác nếu được phân quyền | Phê duyệt ngoại lệ |
| Xem Dashboard hệ thống | — | Chỉ dữ liệu của mình | Vận hành cần xử lý | Toàn sàn theo quyền |
| Xem danh tính bidder khác | Không | Không | Chỉ ngoại lệ được cấp | Chỉ mục đích hợp lệ |

**03\. DANH MỤC, ITEM VÀ HAI KHO SẢN PHẨM**

**3.1. Danh mục chuẩn hệ thống \[CHỐT\]**

| STT | Danh mục | Điều kiện quản trị |
| :---- | :---- | :---- |
| 1 | Đồng hồ | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 2 | Túi xách hàng hiệu | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 3 | Trang sức & đá quý | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 4 | Sneakers | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 5 | Trading Card | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 6 | Figure & mô hình | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 7 | LEGO sưu tầm | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 8 | Đồ cổ | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 9 | Tranh nghệ thuật | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 10 | Máy ảnh & ống kính | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 11 | Nhạc cụ | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 12 | Điện thoại | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 13 | Laptop | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 14 | Nước hoa cao cấp | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |
| 15 | Xe sưu tầm | Admin tạo/sửa/ẩn; Seller chọn; Staff kiểm tra phù hợp |

Danh mục dùng chung cho kênh bán trực tiếp và đấu giá. Không tự tạo danh mục từ biểu mẫu Seller. Khi ngừng dùng category, không xóa lịch sử Item/Order/Auction đã tham chiếu.

**3.2. Định nghĩa hai kho độc lập**

| Tiêu chí | Kho Bày Bán (Fixed-price) | Kho Ký Gửi Đấu Giá |
| :---- | :---- | :---- |
| Vai trò chính | Bán trực tiếp với giá niêm yết | Tạo hồ sơ ký gửi để Staff thẩm định, xếp lịch |
| Giá | Seller niêm yết (sau kiểm duyệt) | Staff đề xuất Starting/Reserve/Buy Now, Seller xác nhận |
| Quantity | \>0, có stock available/reserved/sold | Đơn vị ký gửi; serial (nếu có) \= quantity 1 |
| Condition | Cần khi bán hàng cũ, theo loại hàng | Bắt buộc |
| Trạng thái công khai | Chỉ khi được duyệt và Active | Chỉ khi hồ sơ duyệt, giá xác nhận, phí đóng, lịch có hiệu lực |
| Trạng thái quản lý | Nháp/chờ duyệt/đang bán/tạm dừng/hết hàng/đã bán | Nháp/chờ duyệt/định giá/chờ xác nhận/chờ phí/đã lên lịch/đang đấu giá/kết thúc |
| Chuyển kho | Không có chuyển tự phục vụ | Nếu ngoại lệ phát sinh: Staff xử lý theo luồng được duyệt |

**3.3. Data Entry Rules cho Item \[CHỐT theo Business Rule Catalog 04/11\]**

| Trường | Kho Bày Bán | Kho Ký Gửi | Validation / lưu ý |
| :---- | :---- | :---- | :---- |
| Hình ảnh | Bắt buộc; bước đầu | Bắt buộc; bước đầu | Tối đa 5; JPEG/PNG/WebP/TIFF; tối đa 2 MB/ảnh |
| Tên sản phẩm | Bắt buộc | Bắt buộc | Trim whitespace; cho phép trùng tên |
| Danh mục | Bắt buộc | Bắt buộc | Chọn trong 15 category đang active |
| Brand | Tùy chọn | Tùy chọn | Text tự do; Staff kiểm tra sai lệch, chính tả |
| Quantity | Số nguyên dương | Quy định theo hồ sơ | Nếu có serial thì quantity \= 1; không điều chỉnh item đang giữ |
| Serial | Tùy chọn | Tùy chọn | Có serial cần bằng chứng; kiểm tra trùng theo thương hiệu \+ loại hàng |
| Mô tả | Bắt buộc | Bắt buộc | 25–250 ký tự cho bán trực tiếp; quy tắc đếm ký tự cần đồng bộ FE/BE |
| Tình trạng | Bắt buộc nếu hàng cũ/cần công bố | Bắt buộc | Không che thông tin ảnh hưởng quyết định mua |
| Giá niêm yết | Bắt buộc khi đăng bán | Không áp dụng | Số tiền VND hợp lệ; không để seller tự ấn giá phiên cuối |
| Kênh ký gửi | Không áp dụng | Online / Premium | Không cho tự đổi sau khi workflow đã phát sinh |

**3.4. Hành vi tồn kho và quản trị sản phẩm**

•  Seller có thể tạm ngừng bán (Paused) khi hàng đã bán ở sàn khác hoặc tạm không cung ứng; Buyer không thể đặt đơn mới. Paused không làm hủy Order/Reservation đã được chấp nhận.

•  Out of Stock phản ánh Available Stock \= 0, có thể do bán hết hoặc đang giữ hàng cho Order; không mặc nhiên được Seller dùng như công cụ hủy giao dịch đã tồn tại.

•  Không cho phép sửa quantity, hủy niêm yết hoặc xóa dữ liệu làm mất nhất quán khi Item đã liên kết stock reservation, Order hay Auction Live.

•  Sửa dữ liệu quan trọng sau kiểm duyệt có thể yêu cầu duyệt lại; phạm vi trường “quan trọng” và tự động ẩn listing khi chờ duyệt được đề nghị chuẩn hóa \[CẦN CHỐT\].

•  Không xóa vĩnh viễn những sản phẩm có lịch sử giao dịch; dùng trạng thái ẩn/archived theo quyền để bảo toàn audit và chứng cứ \[ĐỀ XUẤT\].

**04\. KÝ GỬI ONLINE & PREMIUM — ĐIỀU KIỆN VẬN HÀNH**

**4.1. Gói dịch vụ và phân vai**

| Đặc tính | Online | Premium |
| :---- | :---- | :---- |
| Ai giữ hàng trước giao dịch? | Seller giữ và cung ứng theo SLA sau khi giao dịch thành công | Nexus tiếp nhận vật lý sau định giá sơ bộ |
| Ảnh đăng ký | Seller gửi | Seller gửi trước để định giá sơ bộ; về sau có ảnh thực tế chuyên nghiệp |
| Thẩm định | Hình ảnh, hồ sơ, đối chiếu thị trường từ xa | Định giá sơ bộ từ ảnh \+ kiểm định thực tế khi nhận |
| Biên bản hiện trạng | Staff ghi nhận kết quả online trong hồ sơ | Bắt buộc có biên bản nhận, tình trạng, ảnh và kiểm định thực tế |
| Lưu kho | Seller | Nexus |
| Đóng gói/bàn giao | Seller theo SLA | Nexus chịu fulfillment từ kho ký gửi |
| Nhãn hiển thị | Ký gửi Online | Đã kiểm tra trực tiếp (Premium) |
| Dịch vụ cộng thêm | Tư vấn giá, tạo phiên, hỗ trợ vận hành | Chụp ảnh chuyên nghiệp, bảo quản, đóng gói, hỗ trợ chứng cứ khiếu nại |
| Thu phí | Theo báo giá dựa trên định giá Staff cuối | Theo báo giá dựa trên định giá Staff cuối; có phí kiểm định khi rút ở giai đoạn quy định |

**4.2. Online — luồng chuẩn**

01\.  Seller chọn Kho Ký Gửi → chọn Online → tải ảnh trước → nhập thông tin, condition, ghi chú và đề xuất giá mong muốn.

02\.  Hệ thống lưu hồ sơ DRAFT; khi Seller gửi duyệt, hồ sơ PENDING\_REVIEW; ẩn khỏi danh sách đấu giá công khai.

03\.  Staff nhận hồ sơ từ queue, kiểm tra ảnh, nhãn hiệu, category, tính hợp pháp, condition, tính phù hợp giá.

04\.  Staff ghi giá thị trường đánh giá cuối và đề xuất Starting/Reserve/Buy Now (Buy Now tùy chọn); gửi bảng giá dịch vụ.

05\.  Seller chọn đồng ý báo giá, yêu cầu xem xét lại Reserve hoặc rút hồ sơ; mọi quyết định có audit và version báo giá.

06\.  Sau khi Seller chấp nhận, Nexus thu phí ký gửi; chỉ khi xác nhận đã thanh toán thì Staff xếp lịch Auction.

07\.  Auction công khai khi đạt điều kiện trạng thái; nếu thắng và Buyer đã thanh toán, Seller chịu quy trình bàn giao GHN và hậu mãi theo policy.

**4.3. Premium — luồng chuẩn**

01\.  Seller tạo hồ sơ Premium cùng hình ảnh và mô tả tình trạng; chưa gửi hàng vật lý ngay lập tức.

02\.  Staff xem ảnh, định giá sơ bộ và thông báo dự kiến/điều kiện tiếp nhận; định giá này không phải giá chốt cuối.

03\.  Seller đồng ý gửi hàng; hệ thống cấp hướng dẫn tiếp nhận; việc vận chuyển đến Nexus và người chịu phí cụ thể cần policy riêng.

04\.  Staff xác nhận đã nhận hàng thực tế (receipt): mã biên nhận, thời gian, người nhận, số lượng, seal, ảnh và hiện trạng.

05\.  Staff thực hiện kiểm định vật lý, ghi bằng chứng thiếu/sai khác, chụp ảnh chuyên nghiệp, định giá thị trường cuối.

06\.  Staff đề xuất Starting/Reserve/Buy Now và báo phí theo định giá cuối; Seller xem và đưa ra lựa chọn xác nhận/xem xét lại/rút.

07\.  Seller xác nhận giá \+ phí; thanh toán phí dịch vụ trước khi Staff lên lịch. Nexus giữ/bảo quản hàng trong thời gian phiên và chuẩn bị fulfillment.

08\.  Nếu Seller rút sau kiểm định nhưng trước khi chấp nhận giá: thu CHỈ phí kiểm định đã công bố, KHÔNG thu phần còn lại của Premium service fee; quy trình trả hàng/ship hoàn chưa chốt.

**4.4. Quy tắc kiểm soát chứng cứ và vòng đời**

| Mã | Bắt buộc | Lý do / kiểm thử |
| :---- | :---- | :---- |
| CON-01 | Hồ sơ có owner Seller, mode cố định, Item duy nhất và trạng thái rõ ràng | Không thể chuyển mode để né phí hoặc xử lý nhầm hàng. |
| CON-02 | Premium có preliminary valuation trước physical receipt | Không gọi mức giá sơ bộ là giá cuối. |
| CON-03 | Receipt Premium và inspection ghi bản ghi riêng, có thời gian, Staff phụ trách, ảnh/bằng chứng | Tránh tranh chấp mất/hư hỏng, thay đổi condition. |
| CON-04 | Final Assessment của Premium được lập sau kiểm định | Không thu service fee dựa trên ước lượng ban đầu. |
| CON-05 | Seller phải chấp nhận proposal version hiện hành | Không được thanh toán báo giá đã bị sửa. |
| CON-06 | Fee Payment Success là guard trước Staff schedule | Không lên lịch trước khi đóng phí. |
| CON-07 | Rút trước khi chấp nhận giá cuối được ghi rõ mốc workflow | Xác định nghĩa vụ phí kiểm định chính xác. |

**4.5. Ngoại lệ vận hành**

| Tình huống | Cách xử lý/guard | Trạng thái |
| :---- | :---- | :---- |
| Ảnh không đủ hoặc hàng cấm | Yêu cầu bổ sung hoặc từ chối; ghi lý do; chưa công khai | \[CHỐT\] Kiểm duyệt; chi tiết SLA \[CẦN CHỐT\] |
| Hàng đến khác mô tả | Staff lập biên bản sai khác; cần Seller xác nhận lại phương án trước giá cuối | \[ĐỀ XUẤT\] |
| Seller muốn rút Premium sau kiểm định trước giá cuối | Chỉ phí kiểm định đã công bố, không phần còn lại của Premium | \[CHỐT\] nguyên tắc; số tiền \[CẦN CHỐT\] |
| Seller rút sau khi đã chấp nhận/trả phí | Giữ trạng thái pending policy, không tự hoàn/toàn thu | \[CẦN CHỐT\] |
| Hàng vật lý hỏng/mất ở kho | Đánh dấu incident, đóng băng đấu giá và xử lý chứng cứ/quyền bồi thường | \[CẦN CHỐT\] |
| Cần yêu cầu duyệt lại Reserve | Ghi Seller request \+ reason; Staff tạo proposal version mới hoặc từ chối có lý do | \[CHỐT\] quyền yêu cầu; limit \[CẦN CHỐT\] |

**05\. ĐỊNH GIÁ, PHÍ DỊCH VỤ VÀ XÁC NHẬN CỦA SELLER**

**5.1. Quy trình đề xuất giá**

| Biến số | Nguồn quyết định | Vai trò nghiệp vụ |
| :---- | :---- | :---- |
| assessed\_market\_value | Staff chốt sau thẩm định phù hợp Online hoặc kiểm định vật lý Premium | GIÁ CƠ SỞ xác định tier và phí dịch vụ; không nhầm với Starting/Reserve. |
| starting\_price | Staff đề xuất, Seller xác nhận | Giá khởi điểm Lot, cơ sở tính cọc 10% và bước bid 5%. |
| reserve\_price | Staff đề xuất, Seller xác nhận | BẮT BUỘC; nếu highest bid thấp hơn Reserve thì Unsold. |
| buy\_now\_price | Staff đề xuất nếu sử dụng, Seller xác nhận | Tùy chọn; khi mua ngay hợp lệ, kết thúc Lot. |
| increment | Theo chính sách Bid 5% Starting Price và làm tròn đã chốt | Không để Seller tùy ý đặt bước giá trái rule. |
| schedule\_start/end | Staff xếp lịch khi đầy đủ điều kiện | Không dùng giờ tùy chọn quá gần hiện tại để bỏ qua kiểm duyệt. |

**5.2. Nguyên tắc tính phí \[CHỐT\]**

•  Phí dịch vụ được phân tầng dựa trên assessed\_market\_value cuối do Staff chốt; KHÔNG dựa vào Starting Price, Reserve Price, giá thắng hoặc giá Seller tự mong muốn.

•  Bản báo phí phải lưu mode, valuation version, tier được áp dụng, công thức/tỷ lệ/số tiền, thời điểm hiệu lực, loại tiền VND và lựa chọn của Seller.

•  Seller xác nhận phương án giá/phí cuối rồi mới thanh toán service fee. Staff chỉ xếp lịch sau khi thanh toán thành công và hồ sơ đạt kiểm duyệt.

•  Đối với Premium, nếu rút sau physical inspection nhưng trước chấp nhận báo giá cuối, chỉ tính khoản phí kiểm định đã thông báo trước; phần service fee Premium còn lại không được thu.

•  Mọi biểu phí phải được chụp phiên bản trên transaction để tránh Admin sửa bảng giá làm thay đổi nghĩa vụ của hồ sơ cũ.

**5.3. Bảng tham chiếu chính sách phí — chưa điền giá trị khi thiếu phê duyệt**

| Gói | Tier theo Staff Final Value | Số tiền / tỷ lệ | Trạng thái xác nhận |
| :---- | :---- | :---- | :---- |
| Online | Giá trị thị trường thuộc Tier 1 | CHƯA XÁC NHẬN số/ngưỡng | \[CẦN CHỐT\] |
| Online | Giá trị thị trường thuộc Tier 2 | CHƯA XÁC NHẬN số/ngưỡng | \[CẦN CHỐT\] |
| Online | Giá trị thị trường thuộc Tier 3 | CHƯA XÁC NHẬN số/ngưỡng | \[CẦN CHỐT\] |
| Premium | Giá trị thị trường thuộc Tier 1 | CHƯA XÁC NHẬN số/ngưỡng | \[CẦN CHỐT\] |
| Premium | Giá trị thị trường thuộc Tier 2 | CHƯA XÁC NHẬN số/ngưỡng | \[CẦN CHỐT\] |
| Premium | Giá trị thị trường thuộc Tier 3 | CHƯA XÁC NHẬN số/ngưỡng | \[CẦN CHỐT\] |
| Premium | Phí kiểm định khi rút sau inspection trước accept | CHƯA XÁC NHẬN số tiền | \[CẦN CHỐT\] |

Không sử dụng các con số 99.000 / 199.000 / 299.000 / 499.000 / 999.000 VND từng xuất hiện trong trao đổi dưới dạng gợi ý làm giá trị chính thức, vì bản tài liệu/API hiện hành chưa xác nhận đầy đủ ngưỡng và biểu phí.

**5.4. Điều kiện dữ liệu và transaction**

| Tình huống | Xử lý bắt buộc |
| :---- | :---- |
| Staff sửa giá khi Seller đang xem đề xuất | Tạo proposal version mới; mọi accept/fee quote của version cũ không còn hợp lệ. |
| Seller bấm thanh toán dịch vụ hai lần | Đảm bảo idempotency; chỉ một nghĩa vụ phí đã thanh toán được ghi nhận. |
| Phí dịch vụ thanh toán thất bại | Hồ sơ vẫn chờ phí, không lên lịch Auction. |
| Giá thị trường đánh giá lại làm đổi tier | Báo giá version mới; Seller có quyền xác nhận lại. |
| Seller rút trước accept (Online) | Không tự áp dụng phí Premium; quy tắc phí rút Online nếu có cần chốt. |
| Seller rút Premium sau inspection trước accept | Chỉ báo phí kiểm định đã được công bố trước; không thu service fee còn lại. |

**06\. MODERATION, THẨM ĐỊNH & XẾP LỊCH AUCTION**

**6.1. Quy trình Staff Queue**

01\.  Nhận hồ sơ ở queue chờ; mặc định sắp theo submitted\_at tăng dần (FIFO là định hướng cần kiểm tra triển khai).

02\.  Staff nhận hồ sơ (claim): lưu assignee, assigned\_at; không cho hai Staff cùng xử lý như cùng chủ sở hữu một hồ sơ.

03\.  Kiểm tra checklist: danh mục, brand, mô tả, condition, ảnh/bằng chứng, giá, sản phẩm cấm và khung thời gian.

04\.  Duyệt / từ chối / yêu cầu bổ sung: quyết định cần lý do; trả hồ sơ về queue nếu Staff release.

05\.  Tiến hành kiểm định phù hợp mode và chốt proposal giá cuối; Seller xác nhận/trả phí trước khi schedule.

06\.  Staff xếp lịch mở/đóng phiên đảm bảo thời gian hợp lý và không xảy ra đè lịch/vi phạm trạng thái; thông báo Seller.

**6.2. Kiểm duyệt theo checklist**

| Mục | Điều cần kiểm tra | Nếu không đạt |
| :---- | :---- | :---- |
| Hình ảnh | Số lượng/độ rõ nét/đúng sản phẩm; chứng cứ serial/hãng | Yêu cầu bổ sung, chưa public |
| Danh mục \+ brand | Category thuộc danh sách và khớp mặt hàng; brand không gây sai lệch | Sửa nhãn hoặc từ chối rõ lý do |
| Mô tả \+ condition | Đủ nội dung, không che khuyết điểm; condition ký gửi bắt buộc | Yêu cầu sửa, lập lịch sử |
| Tính hợp lệ | Không phải hàng cấm, quyền bán có căn cứ | Từ chối và cảnh báo nếu vi phạm |
| Định giá/lịch | Có giá khởi điểm, Reserve và thời gian vận hành hợp lệ | Chưa xếp lịch, yêu cầu sửa |
| Tiền phí | Seller chấp nhận bản quote mới nhất và thanh toán thành công | Không lên lịch |

**6.3. Lịch đấu giá và chỉnh sửa**

•  MVP 1 Event \= 1 Lot; dữ liệu có thể mở rộng sau này nhưng UI không cần multi-Lot.

•  Staff thiết lập và chịu trách nhiệm lịch. Seller không được tự đặt giờ bắt đầu quá gần hiện tại để bỏ qua kiểm duyệt.

•  Bản ghi Auction tối thiểu có start\_at, end\_at, timezone \+07:00 cho UI, actor lên lịch và các phiên bản chỉnh sửa.

•  Auction đã duyệt khi Seller sửa thông tin trọng yếu phải quay về queue kiểm duyệt nếu policy yêu cầu; khi đã có cọc cần thông báo mọi Buyer bị ảnh hưởng.

•  Khi ACTIVE/ENDED, thao tác chỉnh cấu hình/hủy tùy tiện phải bị chặn; hủy có lý do và quyền Staff đặc biệt kèm hoàn cọc.

•  Độ dài min 1 giờ/max 30 ngày, số lần anti-snipe tối đa 12 từng là hướng trao đổi trước, chưa có bằng chứng chốt cùng luồng Staff mới; cần owner xác nhận trước khi hardcode.

**07\. BIDDING, CỌC, KẾT QUẢ PHIÊN & WINNER DEFAULT**

**7.1. Manual Bid & Buy Now**

| ID | Quy tắc hiệu lực | Ghi chú kiểm thử |
| :---- | :---- | :---- |
| BID-05-01 | Chỉ Manual Bid, loại bỏ Auto/Proxy Bid khỏi MVP | Không để FE hiển thị trường max proxy |
| BID-05-02 | Chỉ người có cọc LOCKED cho Lot mới có thể đặt bid / Buy Now | Kiểm tra server-side mỗi request |
| BID-05-03 | Bước giá tối thiểu 5% Starting Price | Không suy từ bid hiện hành thành 5% mới |
| BID-05-04 | Nếu 5% dưới 10.000: đơn vị làm tròn 1.000; còn lại 10.000; min bid làm tròn lên | Bằng mức threshold và giá âm/0 cần test |
| BID-05-05 | UI có \+5%, \+10%, \+15% và nhập tùy chỉnh; tiền tự nhập làm tròn xuống bội số hợp lệ | BE quyết định giá cuối hợp lệ |
| BID-05-06 | Bid hợp lệ trong 10 phút cuối → tăng thời gian end thêm 3 phút | Chặn bid khi hết giờ server; chống race |
| BID-05-07 | Buy Now hợp lệ chốt ngay tại đúng giá Buy Now; bid ≥ Buy Now chuyển luồng xác nhận mua ngay | Không ghi nhận bid vượt ngưỡng |
| BID-05-08 | Chỉ một người thắng/chấp nhận Buy Now trong giao dịch cạnh tranh | Lock/transaction, idempotency |
| BID-05-09 | Người tham gia khác được hiển thị qua Paddle ẩn danh | Không lộ real ID |

**7.2. Quy tắc tiền cọc và Wallet**

| Bước | Sự kiện | Tác động ví / ledger |
| :---- | :---- | :---- |
| Khóa cọc | Buyer đăng ký tham gia Lot | Giữ 10% Starting Price từ Available sang Locked; lưu lock ID; chống trừ hai lần. |
| Người thua | Đóng Lot có winner | Hoàn cọc về Available Balance; ghi refund lock một lần. |
| Unsold | Không có giá đạt Reserve | Toàn bộ người tham gia được hoàn cọc về ví; trạng thái UNSOLD khác CANCELLED. |
| Winner | Có giá thắng hợp lệ | Cọc được cấn trừ vào số tiền còn phải trả, không hoàn lên Available. |
| Winner không trả do mình | Hết deadline 24h | Tịch thu 100% cọc; chia 70% Seller/30% sàn; \-20 điểm Buyer; chốt NOT\_COMPLETED. |
| Lỗi VNPAY/Nexus | Không thanh toán do lỗi có chứng cứ hệ thống | Không áp dụng tịch thu/trừ điểm vì lỗi Buyer; cách gia hạn/khôi phục cần điều kiện vận hành. |
| Cancel có quyền | Staff hủy Lot | Lưu lý do, hoàn cọc hợp lệ atomically và audit. |

Xung đột cần chốt: tài liệu cũ từng nêu tiền cọc tối thiểu 5.000.000 và làm tròn 1.000.000 nhưng tài liệu v0.3 và Business Rules Catalog 04/11 dùng 10% Starting Price. Bản v0.5 không tự áp dụng mức sàn/làm tròn nếu chưa xác nhận.

**7.3. Quyết định mới: winner thanh toán trễ 24h**

01\.  Khi Lot đóng và có winner, tạo kết quả tạm chờ thanh toán, payment\_due\_at \= time\_won \+ 24h; tiền cọc winner được giữ để cấn trừ.

02\.  Winner thanh toán đầy đủ phần còn lại trước deadline → tạo giao dịch Order fulfillment hợp lệ, xử lý vận chuyển theo Online/Premium.

03\.  Nếu quá deadline do lỗi Buyer: xác nhận chứng cứ, đóng kết quả thành giao dịch không hoàn tất; không chuyển quyền mua cho người bid thứ hai/thứ ba.

04\.  Thực hiện một lần tịch thu cọc, phân bổ 70% cho Seller – 30% Nexus, giảm 20 điểm Reputation Buyer và thông báo.

05\.  Nếu lỗi thuộc gateway/Nexus, không xử phạt Buyer; đánh dấu exception và giao cho Staff xác minh, không hủy/tịch thu tự động.

06\.  Seller có thể tạo một hồ sơ/phiên mới theo policy khác; giao dịch mới là thực thể độc lập, không phải chuyển tiếp quyền thắng ở phiên đã đóng.

**7.4. Kết thúc phiên — bảng quyết định**

| Điều kiện | Outcome | Xử lý cọc | Ghi chú |
| :---- | :---- | :---- | :---- |
| Có valid Buy Now | ENDED \+ winner, chờ thanh toán | Cọc winner cấn trừ; others release | Đóng tức thì ở Buy Now Price |
| Hết giờ, cao nhất ≥ Reserve | ENDED \+ winner, chờ thanh toán | Cọc winner cấn trừ; others release | 24h thanh toán phần còn lại |
| Hết giờ, không đạt Reserve | UNSOLD | Hoàn tất cả | Không coi Seller vi phạm |
| Staff hủy có lý do | CANCELLED | Hoàn cọc theo policy | Audit & thông báo |
| Winner tự lỗi không trả 24h | TRANSACTION\_NOT\_COMPLETED | Tịch thu 100% cọc winner; chia 70/30 | Không mời bidder khác |
| Payment gateway lỗi | EXCEPTION / PENDING\_REVIEW | Không tịch thu do lỗi Buyer | Cần xử lý quyền, audit |

**08\. BÁN TRỰC TIẾP: CHECKOUT, ORDER VÀ THANH TOÁN P0**

**8.1. Seller confirm 30 phút \[CHỐT\]**

01\.  Đơn hợp lệ vào trạng thái chờ Seller sau khi COD tạo thành công hoặc VNPAY đã xác minh Payment thành công.

02\.  Ghi seller\_confirmation\_deadline \= entered\_pending\_confirmation\_at \+ 30 phút.

03\.  Seller có quyền xác nhận hoặc từ chối (có lý do) trong cửa sổ 30 phút; cập nhật audit, thông báo Buyer.

04\.  Đúng hạn 30 phút, nếu chưa có phản hồi và đơn vẫn hợp lệ, scheduler tự xác nhận; confirmed\_by \= SYSTEM.

05\.  Scheduler bắt buộc kiểm tra lại trạng thái trong transaction; không auto-confirm đơn Cancelled/Rejected/đang có yêu cầu hủy chờ giải quyết.

06\.  Đếm 48h/72h bàn giao GHN kể từ confirmed\_at, kể cả confirmed\_by là Seller hay System; auto-confirm không có nghĩa đã đóng gói/giao.

**8.2. VNPAY: giữ Stock 15 phút gắn Order/Checkout \[CHỐT\]**

| Mã | Quy tắc | Tình huống kiểm thử |
| :---- | :---- | :---- |
| RES-01 | Reservation TTL 15 phút từ thời điểm tạo, gắn Buyer \+ Order/Checkout \+ Item \+ qty | Buyer A checkout lúc 09:00 → expires 09:15 |
| RES-02 | Available giảm, không cho Buyer khác mua phần hàng đã reserve | Stock=1, Buyer B nhận Out of Stock |
| RES-03 | Buyer A retry failed VNPAY trên chính Order khi reservation ACTIVE | Available \= 0 nhưng A vẫn được retry |
| RES-04 | Retry mở PaymentAttempt mới nhưng không thay đổi expires\_at | Thử lại 09:10 không kéo sang 09:25 |
| RES-05 | VNPAY success hợp lệ chuyển hold từ checkout sang Order | Không release lại vào Available |
| RES-06 | Hết TTL chưa Paid: kiểm tra Attempt chưa rõ trước khi release | Không bán đè khi callback trễ |
| RES-07 | Đã hết hạn: chỉ tạo reservation mới khi còn available | Không lấy lại hàng đã được Buyer khác mua |
| RES-08 | Callback/retry/expire job phải idempotent | Một Payment PAID; một Reservation release |

**8.3. Phân biệt COD và VNPAY**

| Giai đoạn | VNPAY Sandbox | COD via GHN |
| :---- | :---- | :---- |
| Đặt đơn | Tạo Order/Reservation rồi tiến hành Payment Attempts | Tạo đơn hợp lệ và giữ stock Order ngay khi nhận COD |
| Payment trước giao hàng | PAID/HELD chỉ khi đã xác minh IPN/callback đủ điều kiện | UNPAID; không được đặt Paid khi Seller xác nhận |
| Seller confirm | 30 phút từ lúc đơn vào pending sau Paid | 30 phút từ đơn COD hợp lệ vào pending |
| Đơn bị từ chối/hủy trước giao | Refund Record mô phỏng 100% prepaid theo policy | Không tạo refund tiền chưa thu |
| GHN giao thành công | Bắt đầu cửa sổ 7 ngày cho return/settlement | GHN thu COD; cập nhật Payment theo bằng chứng |
| Return hợp lệ | Refund Record mô phỏng sau xác nhận hàng về | Refund mô phỏng nếu khoản COD đã thu |

**8.4. Payment callback và các tình huống cạnh tranh**

•  IPN VNPAY phải kiểm tra chữ ký, Order, số tiền, trạng thái, số giao dịch và idempotency; không tin returnUrl của browser làm bằng chứng Paid.

•  Không tạo Order/Payment hai lần từ callback bị gửi lặp; mỗi PaymentAttempt có reference và trạng thái riêng.

•  Stock không được release trong khi một attempt còn không chắc chắn kết quả; xác minh trước khi bảo toàn hoặc giải phóng.

•  COD khác prepaid; một Order được coi là payment completed chỉ theo sự kiện hợp lệ của từng phương thức.

•  Hoàn tiền VNPAY Sandbox không biểu đạt đã chuyển tiền ngân hàng thật. Theo quyết định 26/11/2026, huỷ hợp lệ đơn Mua trên sàn đã trả VNPay cộng tiền vào ví Luna Cyana và ghi sổ REFUND trong cùng transaction; bản ghi cũ cần đối soát riêng trước khi bù tiền.

**09\. GIAO HÀNG, HỦY, RETURN/REFUND VÀ SETTLEMENT**

**9.1. SLA và ai bàn giao hàng**

| Trường hợp | Chủ thể bàn giao | Kích hoạt đồng hồ | Mốc kiểm soát |
| :---- | :---- | :---- | :---- |
| Fixed-price | Seller | confirmed\_at (Seller/System) | 48h cảnh báo; tối đa 72h GHN phải nhận |
| Auction Online | Seller | Winner thanh toán thành công | 48h cảnh báo; tối đa 72h GHN phải nhận |
| Auction Premium | Nexus/Staff kho | Winner thanh toán thành công | Nexus chịu fulfillment; cần nội quy quản kho |
| GHN chỉ tạo mã vận đơn | Chưa tính đã bàn giao | Không đổi trạng thái chỉ vì tạo vận đơn | GHN\_ACCEPTED là điều kiện chứng minh |
| GHN chậm sau đã nhận đúng hạn | Carrier / vận hành | Theo tracking | Không tự động quy trách nhiệm cho Seller |

**9.2. Hủy đơn và xử lý uy tín**

•  Buyer gửi hủy có lý do trước khi GHN xác nhận nhận hàng. Seller duyệt/từ chối theo điều kiện và lý do; nếu hủy hợp lệ thì không trừ uy tín hai bên.

•  Nếu Buyer prepaid: tạo Refund Record mô phỏng 100%; nếu COD chưa thu: không phát sinh refund tiền thanh toán.

•  Khi GHN đã nhận hàng, không dùng luồng hủy Order thông thường; chuyển sang return/refund sau giao theo điều kiện.

•  Seller từ chối vì hết hàng thực tế: phải ghi lý do, cập nhật trạng thái sản phẩm, xử lý refund và vi phạm nếu lỗi Seller.

•  Quá 72 giờ tính từ xác nhận Order mà GHN chưa nhận hàng: hủy xử lý theo policy, hoàn tiền nếu prepaid, ghi sự kiện uy tín có kiểm soát.

**9.3. Return & Refund sau giao trong 7 ngày**

| Quy tắc | Điều kiện / hậu quả |
| :---- | :---- |
| Cửa sổ gửi yêu cầu | Buyer có 7 ngày từ thời điểm GHN Delivered; thời điểm submit quyết định hợp lệ, không phải thời điểm Staff xử xong. |
| Lý do hợp lệ | Sai hàng, sai mô tả/tình trạng đáng kể, hỏng/lỗi khi nhận, thiếu hàng hoặc phụ kiện được cam kết. |
| Không hợp lệ | Đổi ý, đặt nhầm, không thích; lỗi đã được Seller công khai đầy đủ trước mua không mặc nhiên hợp lệ. |
| Evidence | Buyer nêu lý do, mô tả, ảnh/bằng chứng; Staff/CSKH xem xét, quyết định kèm lý do. |
| Settlement | Mọi claim đúng hạn đang mở đều HOLD payout ngay cả khi đã sang ngày thứ 8\. |
| Sau Staff chấp thuận | Buyer gửi hoàn hàng, kiểm tra hàng trả về, rồi mới ghi Refund Record mô phỏng. |
| Không có claim đúng hạn | Sau 7 ngày đủ điều kiện Completed / Settlement nếu không có khoản giữ hay nghĩa vụ khác. |
| Vận chuyển hàng trả / deadline gửi | Chưa đủ dữ liệu để áp mức phí và thời hạn tự động; cần chốt. |

**9.4. Tách 5 loại trạng thái**

| Nhóm | Ví dụ trạng thái | Không được đồng nhất với |
| :---- | :---- | :---- |
| Order | PENDING\_CONFIRMATION, CONFIRMED, PREPARING, SHIPPED, DELIVERED, COMPLETED, CANCELLED | Payment / Shipment |
| Payment | UNPAID, PENDING, PAID, HELD | Order đã giao |
| Shipment | CREATED, GHN\_ACCEPTED, IN\_TRANSIT, DELIVERED, FAILED | Order đã thanh toán |
| Return Request | PENDING\_REVIEW, APPROVED, REJECTED, RETURNING, RETURNED | Refund đã chuyển |
| Settlement / Refund | HELD, ELIGIBLE, SETTLED; REFUND\_PENDING, REFUNDED\_SIMULATED | Order chỉ Delivered |

**10\. DASHBOARD, NOTIFICATIONS, UX & THÔNG TIN HIỂN THỊ**

**10.1. Staff Dashboard — tác nghiệp, không mặc định báo cáo tài chính**

| Khối | Dữ liệu nên hiển thị | Tác vụ tương ứng | Trạng thái |
| :---- | :---- | :---- | :---- |
| KPI chờ duyệt | Hồ sơ sản phẩm mới, Seller xác minh, Auction mới | Xem queue / claim / release | \[ĐỀ XUẤT UI\] |
| Premium pipeline | Chờ định giá sơ bộ, chờ nhận hàng, cần inspection, chờ Seller quyết định | Thực hiện từng bước workflow | \[ĐỀ XUẤT UI\] |
| Phiên sắp diễn ra | Lịch đã duyệt, phiên gần start, giao dịch thắng chờ trả | Kiểm tra cảnh báo/vi phạm | \[ĐỀ XUẤT UI\] |
| Giao hàng | Đơn gần 48h/72h, chưa GHN nhận | Xử lý vận hành | \[ĐỀ XUẤT UI\] |
| Khiếu nại | Refund/return/chủ thể đang chờ Staff | Xem evidence & quyết định | \[ĐỀ XUẤT UI\] |
| Tài chính tổng sàn | Doanh thu toàn hệ thống, báo cáo tổng tiền | Chỉ Admin/role có quyền | \[ĐỀ XUẤT BẢO MẬT\] |

**10.2. Seller Portal & Buyer Portal**

| Màn hình | Nội dung bắt buộc / lưu ý UX |
| :---- | :---- |
| Seller Dashboard | Đơn chưa giao, sản phẩm đang bày bán, Auction active/upcoming, giao dịch hoàn tất, doanh thu thuộc Seller; không rò số liệu Seller khác. |
| Seller Inventory | Hai kho tách tab; tìm tên/brand, lọc category/status, sort theo ngày/giá khi phù hợp; nút Thêm vào kho. |
| Add Item | Bước 1 upload ảnh; bước 2 nhập chi tiết; chọn luồng Bày Bán/Ký Gửi; riêng Ký Gửi chọn Online/Premium. |
| My Auctions | Danh sách của Seller với trạng thái rõ, lý do reject, lịch, cọc/payout theo phạm vi; không cho chỉnh cấu hình khi LIVE/ENDED. |
| Staff Review | Queue có claim/release, FIFO gợi ý, checklist kiểm định, hành động yêu cầu sửa/approve/reject, đầy đủ audit. |
| Buyer Auction Detail | Giá cao nhất, minimum next bid, manual entry, \+5/10/15, countdown, Reserve và Buy Now (nếu có), paddle ẩn danh. |
| Buyer Product Explorer | Tab Toàn bộ / Đấu giá / Mua sắm, active đúng trạng thái; reset bộ lọc không ép tab về Toàn bộ; tìm kiếm chung trên Header. |
| Notifications | Hiện Seller: duyệt/từ chối, lên lịch/bắt đầu/kết thúc, thay đổi bid, đơn hàng, return; Buyer: cọc/bid/phiên/thanh toán/giao hàng. |
| Profile & Account | Edit profile và địa chỉ theo ownership, không lộ dữ liệu riêng cho người không thuộc giao dịch. |

**10.3. Các nguyên tắc UI tránh gây hiểu nhầm**

•  Giao diện và thông báo hoàn toàn bằng tiếng Việt; nội dung “Đã hoàn tiền” của sandbox cần có chú thích rõ là hoàn tiền mô phỏng khi phù hợp.

•  Dùng nhãn “Đã kiểm tra trực tiếp” cho Premium sau khi đã có chứng cứ physical inspection, không gắn ở giai đoạn định giá sơ bộ.

•  Không hiển thị Item Ký Gửi chưa được duyệt, chưa trả phí hoặc chưa xếp lịch như Auction đang bán.

•  Cần phân biệt không đạt giá sàn (không bán được) và hủy phiên do vi phạm, tránh áp phạt sai.

•  Không hiển thị khoản tiền cọc bị khóa như Available Balance; bảo toàn trạng thái khi refresh hoặc callback chậm.

•  Khi Seller reset bộ lọc trang Explore, chỉ xóa filter form, giữ tab Toàn bộ/Đấu giá/Mua sắm đang chọn \[yêu cầu UI cập nhật\].

**11\. STATE TRANSITIONS, SỰ KIỆN & BUSINESS INVARIANTS**

**11.1. Ký gửi Online/Premium — trạng thái khuyến nghị**

| Từ | Sự kiện / Guard | Đến | Nguồn quyết định |
| :---- | :---- | :---- | :---- |
| DRAFT | Seller gửi duyệt; item hợp lệ | PENDING\_REVIEW | \[CHỐT\] |
| PENDING\_REVIEW | Staff duyệt Online | APPRAISAL | \[ĐỀ XUẤT enum\] |
| PENDING\_REVIEW | Premium định giá sơ bộ | PRELIMINARY\_APPRAISED | \[CHỐT bước\] |
| PRELIMINARY\_APPRAISED | Nexus nhận được hàng | PHYSICALLY\_RECEIVED | \[CHỐT bước\] |
| PHYSICALLY\_RECEIVED | Staff hoàn tất kiểm định | INSPECTED | \[CHỐT bước\] |
| APPRAISAL / INSPECTED | Staff gửi final proposal & fee quote | AWAITING\_SELLER\_DECISION | \[CHỐT\] |
| AWAITING\_SELLER\_DECISION | Seller yêu cầu xem lại Reserve | REAPPRAISAL\_REQUESTED | \[CHỐT quyền\] |
| AWAITING\_SELLER\_DECISION | Seller rút hồ sơ | WITHDRAWN | \[CHỐT quyền, phí tùy giai đoạn\] |
| AWAITING\_SELLER\_DECISION | Seller chấp nhận proposal version | AWAITING\_SERVICE\_FEE | \[CHỐT\] |
| AWAITING\_SERVICE\_FEE | Đã thanh toán phí hợp lệ | READY\_TO\_SCHEDULE | \[CHỐT\] |
| READY\_TO\_SCHEDULE | Staff gán lịch sau duyệt | SCHEDULED | \[CHỐT\] |
| SCHEDULED | server time ≥ start\_at | ACTIVE | \[CHỐT\] |
| ACTIVE | timer kết thúc / Buy Now | ENDED / UNSOLD | \[CHỐT\] |

**11.2. Các bất biến bắt buộc**

| ID | Invariant | Kỹ thuật kiểm soát gợi ý |
| :---- | :---- | :---- |
| INV-V-01 | Một đơn vị hàng không bán cho hai Buyer cùng thời điểm | Lock/transaction; unique reservation/order allocation |
| INV-V-02 | Một Lot tối đa một winner đang có quyền thanh toán | Atomic close & unique active outcome |
| INV-V-03 | Cọc không cùng lúc LOCKED và REFUNDED/FORFEITED | Wallet ledger state machine \+ idempotency |
| INV-V-04 | Payment đã xác minh không được ghi nhận thành công hai lần | Unique provider transaction \+ event key |
| INV-V-05 | Checkout retry không được kéo dài TTL reservation 15 phút | Store created\_at/expires\_at bất biến |
| INV-V-06 | Một hồ sơ chỉ lên lịch sau final Seller accept \+ phí đã PAID | Guard trên auction create/update |
| INV-V-07 | Premium final appraisal phải có kiểm định vật lý | Foreign keys / status guard |
| INV-V-08 | Return mở đúng hạn ngăn payout đến khi xử lý xong | Settlement hold check |
| INV-V-09 | Seller không được xem bidder PII chỉ qua lịch sử bid | Paddle public projection |
| INV-V-10 | Winner timeout không tạo winner mới từ bidder 2 | Outcome terminal status guard |

**12\. USE CASE MỞ RỘNG V0.5**

**UC-16 — Ký gửi Online và xác nhận báo giá**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| Actor chính / liên quan | Seller, Staff |
| Tiền điều kiện | Seller được cấp quyền bán; Item ký gửi có đủ ảnh/mô tả/condition |
| Trigger | Seller gửi hồ sơ Online |
| Hậu điều kiện | Hồ sơ được xếp lịch khi đầy đủ guard, lưu actor và lịch sử giá/phí. |

**Luồng thành công**

01\.  Tạo hồ sơ Online PENDING\_REVIEW, không công khai.

02\.  Staff nhận queue, xem bằng chứng, đánh giá giá trị thị trường cuối.

03\.  Staff tạo Starting Price, Reserve bắt buộc, Buy Now tùy chọn và báo phí.

04\.  Seller xem bản proposal hiện hành, bấm Đồng ý.

05\.  Seller thanh toán phí; Staff xác nhận trạng thái đủ điều kiện và xếp lịch.

**Nhánh ngoại lệ / kiểm soát**

•  Seller đề nghị xem lại Reserve: Staff ghi nhận và tạo proposal version mới nếu chấp nhận.

•  Không đủ bằng chứng: request bổ sung hoặc reject có lý do.

•  Thanh toán phí thất bại: không schedule.

**Tiêu chí nghiệm thu**

•  Given hồ sơ chưa trả phí, When Staff schedule, Then từ chối.

•  Given Seller accept báo giá cũ, When proposal được sửa, Then từ chối và yêu cầu xác nhận lại.

**UC-17 — Premium từ ảnh đến kiểm định thực tế**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| Actor chính / liên quan | Seller, Staff, Nexus kho |
| Tiền điều kiện | Seller có hồ sơ Premium hợp lệ |
| Trigger | Seller gửi ảnh và mô tả |
| Hậu điều kiện | Có chuỗi bằng chứng từ ảnh ban đầu đến inspection và final proposal. |

**Luồng thành công**

01\.  Staff đánh giá sơ bộ bằng ảnh; chưa coi là giá cuối.

02\.  Seller gửi hàng theo hướng dẫn tiếp nhận.

03\.  Staff xác nhận physical receipt với ảnh, biên bản, mã nhận hàng.

04\.  Staff kiểm định vật lý và ghi kết quả.

05\.  Staff định giá cuối, ra proposal và service fee tier tương ứng.

06\.  Seller chấp nhận giá/phí và thanh toán; Staff xếp lịch.

**Nhánh ngoại lệ / kiểm soát**

•  Hàng khác ảnh: lập discrepancy report và yêu cầu Seller xác nhận.

•  Seller rút sau kiểm định nhưng trước chấp nhận: chỉ charge announced inspection fee.

•  Mức phí kiểm định/chi phí hoàn gửi chưa xác định: dừng ở trạng thái cần xử lý theo chính sách chốt sau.

**Tiêu chí nghiệm thu**

•  Given chưa có receipt, When Staff final appraisal Premium, Then chặn.

•  Given Seller withdraw đúng mốc, Then không tính remainder Premium service fee.

**UC-18 — Staff nhận/trả hồ sơ kiểm duyệt**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| Actor chính / liên quan | Staff |
| Tiền điều kiện | Hồ sơ chưa bị claim hoặc claim do Staff hiện tại sở hữu |
| Trigger | Staff chọn Nhận hồ sơ |
| Hậu điều kiện | Queue và history phản ánh chính xác assignee. |

**Luồng thành công**

01\.  Server kiểm tra quyền và trạng thái queue.

02\.  Staff claim hồ sơ, lưu assignee và assigned\_at.

03\.  Staff thao tác checklist và đưa ra quyết định.

04\.  Nếu nhả hồ sơ, release về queue với audit và thời gian.

**Nhánh ngoại lệ / kiểm soát**

•  Hai Staff claim đồng thời: chỉ một nhận thành công.

•  Staff không được giao nhận xét hoặc xử lý hồ sơ đã bị người khác claim trái phép.

**Tiêu chí nghiệm thu**

•  Given hồ sơ bị Staff A claim, When Staff B claim, Then 409 Conflict.

•  Given Staff A release, Then hồ sơ trở về hàng chờ.

**UC-19 — Winner không thanh toán trong 24 giờ**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| Actor chính / liên quan | Winner, System, Staff, Seller |
| Tiền điều kiện | Đấu giá đã có winner, deadline hợp lệ |
| Trigger | Job xử lý winner unpaid sau deadline |
| Hậu điều kiện | Không có winner mới và ledger chỉ ghi một lần. |

**Luồng thành công**

01\.  Kiểm tra payment success và mọi pending attempt.

02\.  Nếu Buyer default được xác minh, đánh dấu giao dịch không hoàn tất.

03\.  Tịch thu cọc, chia 70% Seller/30% Nexus, trừ 20 Buyer reputation.

04\.  Đóng lot outcome terminal; không chuyển winner sang bidder khác.

05\.  Gửi thông báo và lưu audit.

**Nhánh ngoại lệ / kiểm soát**

•  Payment gateway lỗi: không phạt Buyer; Staff xem xét.

•  Job chạy trùng: không trừ cọc/điểm hai lần.

•  Không cho Seller tự chọn bidder 2 sau khi Lot đóng.

**Tiêu chí nghiệm thu**

•  Given Buyer default, Then No second bidder promotion.

•  Given system failure, Then no forfeiture.

**UC-20 — Checkout VNPAY retry khi stock còn 0**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| Actor chính / liên quan | Buyer, VNPAY, System |
| Tiền điều kiện | Buyer sở hữu reservation ACTIVE cho cùng Order |
| Trigger | VNPAY attempt đầu thất bại |
| Hậu điều kiện | Một Order giữ được stock khi thanh toán hợp lệ, không trùng payment. |

**Luồng thành công**

01\.  Buyer chọn Thử lại thanh toán trên Order cũ.

02\.  Server xác thực reservation owner và hạn 15 phút.

03\.  Tạo PaymentAttempt mới, giữ nguyên expires\_at.

04\.  Xác minh callback; nếu Paid chuyển stock sang Order.

**Nhánh ngoại lệ / kiểm soát**

•  Buyer khác có available=0: bị chặn.

•  Reservation hết hạn: tạo checkout mới nếu còn stock, không sử dụng hold cũ.

•  Payment callback không rõ: không release sớm gây oversell.

**Tiêu chí nghiệm thu**

•  Given available=0 nhưng cùng owner active reservation, Then retry permitted.

•  Given expires\_at cũ, Then retry cannot extend.

**UC-21 — Seller 30 phút không phản hồi**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| Actor chính / liên quan | Seller, System, Buyer |
| Tiền điều kiện | Order đang PENDING\_CONFIRMATION hợp lệ |
| Trigger | Tới seller\_confirmation\_deadline |
| Hậu điều kiện | Đơn được xác nhận đúng điều kiện mà không đụng chứng từ Payment. |

**Luồng thành công**

01\.  Scheduler khóa Order/kiểm tra trạng thái mới nhất.

02\.  Nếu chưa xác nhận/từ chối/hủy và không có request hủy chờ xử lý, tự xác nhận.

03\.  Lưu confirmed\_by=SYSTEM, confirmed\_at.

04\.  Thông báo Buyer/Seller; bắt đầu SLA GHN 48h/72h.

**Nhánh ngoại lệ / kiểm soát**

•  Order đã hủy/rejected: không auto-confirm.

•  Scheduler chạy nhiều lần: chỉ một chuyển trạng thái.

**Tiêu chí nghiệm thu**

•  Given deadline passed and still pending, Then auto-confirm once.

•  Given cancelled, Then no auto-confirm.

**UC-22 — Hoàn tiền mô phỏng sau hủy/đổi trả**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| Actor chính / liên quan | Staff / Seller / System |
| Tiền điều kiện | Payment prepaid đã Paid hoặc COD đã thu, Refund được phê duyệt |
| Trigger | Order hủy hợp lệ hoặc Return hoàn tất |
| Hậu điều kiện | Audit và ledger nhất quán, không khẳng định ngân hàng đã hoàn. |

**Luồng thành công**

01\.  Kiểm tra amount, payment source, điều kiện hoàn.

02\.  Tạo Refund Record trong DB với idempotency reference.

03\.  Chuyển status REFUNDED\_SIMULATED khi nghiệp vụ hoàn tất.

04\.  Hiển thị lịch sử và chú thích hoàn tiền mô phỏng; không gọi ngân hàng thật.

**Nhánh ngoại lệ / kiểm soát**

•  COD chưa thu: không tạo bản ghi hoàn prepaid.

•  Gửi callback/command hai lần: không tạo hai khoản refund thành công.

•  Return chưa có hàng hoàn: chưa ghi Refund thành công.

**Tiêu chí nghiệm thu**

•  Given approved prepaid cancellation, Then refund record created.

•  Given duplicate command, Then only one completed refund.

**UC-23 — Buyer gửi Return trong 7 ngày và giữ tiền**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| Actor chính / liên quan | Buyer, Staff/CSKH, Seller |
| Tiền điều kiện | GHN đã giao thành công; chưa quá thời hạn yêu cầu |
| Trigger | Buyer gửi Return Request hợp lệ |
| Hậu điều kiện | Seller payout không được giải ngân sai khi dispute đang mở. |

**Luồng thành công**

01\.  Buyer nêu lý do thuộc nhóm cho phép và cung cấp chứng cứ.

02\.  System ghi submitted\_at, lock settlement ngay.

03\.  Staff review và đưa quyết định có lý do.

04\.  Nếu duyệt, Buyer hoàn hàng; Staff xác minh hàng về.

05\.  Refund mô phỏng theo điều kiện và kết thúc yêu cầu; xử lý settlement tương ứng.

**Nhánh ngoại lệ / kiểm soát**

•  Buyer đổi ý: reject theo policy.

•  Claim được nộp ngày thứ 6 nhưng Staff xử ngày thứ 8: giữ payout xuyên deadline.

•  Hàng hoàn chưa về: chưa refund thành công.

**Tiêu chí nghiệm thu**

•  Given return submitted day 6, Then no payout day 8 while open.

•  Given item not returned, Then no refund completed.

**13\. ACCEPTANCE CRITERIA V0.5 — MA TRẬN TEST THEO NHÓM**

| ID | Miền | Given | When | Then |
| :---- | :---- | :---- | :---- | :---- |
| AC-05-01 | Account | Email chưa verified | đăng nhập chức năng chính | Bị chặn, chỉ cho verify |
| AC-05-02 | Inventory | Item mới chưa Staff approve | Buyer tìm kiếm | Không xuất hiện trong public listing |
| AC-05-03 | Inventory | Seller có Item active ở kho Bày Bán | chuyển sang ký gửi tự phục vụ | Từ chối thao tác chuyển kho |
| AC-05-04 | Item | Seller upload ảnh thứ 6 hoặc \>2MB | submit | Trả lỗi validation cụ thể |
| AC-05-05 | Item | Seller nhập serial | quantity \> 1 | Bị chặn/đặt quantity \=1 |
| AC-05-06 | Item | Seller thiếu condition ký gửi | submit | Không gửi duyệt |
| AC-05-07 | Item | Mô tả bày bán dưới 25 hoặc trên 250 ký tự | submit | Không hợp lệ |
| AC-05-08 | Category | Seller gửi category không active | save | Bị chặn; không tự thêm category |
| AC-05-09 | Consign | Premium chưa có preliminary valuation | yêu cầu nhận hàng theo bước chính thức | Không bỏ qua thẩm định ảnh |
| AC-05-10 | Consign | Premium chưa physical receipt và inspection | tạo final proposal | Từ chối |
| AC-05-11 | Consign | Seller rút sau inspection trước accept | tính phí | Chỉ phí inspection đã công bố |
| AC-05-12 | Consign | Seller chưa chấp nhận proposal hiện hành | pay service fee/schedule | Không được schedule |
| AC-05-13 | Consign | Fee chưa PAID | Staff xếp lịch | Từ chối và ghi lý do |
| AC-05-14 | Consign | Staff đổi giá trị thị trường cuối | tính phí tier | Dùng assessed final, không dùng Starting/Reserve |
| AC-05-15 | Moderation | Hồ sơ đã Staff A claim | Staff B claim | Chỉ một Staff thành công |
| AC-05-16 | Auction | Lot chưa ACTIVE | Buyer đặt bid | Từ chối |
| AC-05-17 | Auction | Buyer chưa khóa cọc | đặt bid / Buy Now | Từ chối |
| AC-05-18 | Auction | Bid dưới minimum after rounding | submit | Từ chối đúng quy tắc làm tròn |
| AC-05-19 | Auction | Valid bid còn 8 phút | accept | end\_at \+3 phút |
| AC-05-20 | Auction | Bid \>= Buy Now | submit | Chuyển confirm Buy Now, không ghi bid vượt |
| AC-05-21 | Auction | Hai Buy Now đồng thời | confirm | Chỉ một winner hợp lệ |
| AC-05-22 | Auction | Highest valid bid thấp hơn Reserve khi hết giờ | close | UNSOLD và hoàn cọc tất cả |
| AC-05-23 | Auction | Winner default sau 24h do Buyer | close | Mất cọc, \-20, chia 70/30, không mời bidder 2 |
| AC-05-24 | Auction | Gateway lỗi | timeout | Không tịch thu cọc hay trừ uy tín do lỗi Buyer |
| AC-05-25 | Wallet | Refund cọc event bị gửi trùng | handle | Available tăng chỉ một lần |
| AC-05-26 | VNPAY | Buyer A giữ stock cuối 15 phút | Buyer B checkout | B không thể mua reserved quantity |
| AC-05-27 | VNPAY | Buyer A reservation active và available=0 | A retry | A retry cùng Order thành công nếu hợp lệ |
| AC-05-28 | VNPAY | A retry vào phút 10 | attempt mới | expires\_at vẫn phút 15 ban đầu |
| AC-05-29 | VNPAY | Callback trùng | handle | Không tạo 2 PAID/Order |
| AC-05-30 | Order | Pending Seller đến phút 30 | scheduler | Auto-confirm một lần, actor System |
| AC-05-31 | Order | Order đã Cancelled | scheduler chạy trễ | Không auto-confirm |
| AC-05-32 | COD | COD mới tạo, chưa GHN thu | Seller xác nhận | Payment vẫn UNPAID |
| AC-05-33 | Shipping | Seller đã tạo GHN label | nhưng GHN chưa nhận | Không tính đã bàn giao |
| AC-05-34 | Shipping | GHN chưa nhận sau 72h | SLA event | Hủy/hoàn theo policy, không cộng dồn 48+72 |
| AC-05-35 | Return | Buyer nộp claim ngày thứ 6 | Staff xét ngày thứ 8 | Giữ payout đến khi xử lý xong |
| AC-05-36 | Return | Buyer đổi ý, không có lỗi hàng | yêu cầu return | Reject theo policy |
| AC-05-37 | Refund | Prepaid cancellation hợp lệ | xử lý hoàn | Có Refund Record mô phỏng, không gọi bank refund |
| AC-05-38 | Refund | Đã refund successful | retry command | Không hoàn hai lần |
| AC-05-39 | Security | Seller biết bidder ID/Paddle | truy xuất PII bidder khác | 403 hoặc projection ẩn danh |
| AC-05-40 | Security | Staff không có quyền báo cáo tài chính | mở all-system revenue | 403/không hiển thị dữ liệu |
| AC-05-41 | UI | Buyer ở tab Đấu giá và có filter | nhấn Đặt lại | Xóa filter nhưng giữ tab Đấu giá |
| AC-05-42 | UI | Hồ sơ Premium chỉ sơ bộ | render badge | Chưa được gắn “Đã kiểm tra trực tiếp” |

**14\. DATA DICTIONARY & BUSINESS RULE — API MAPPING**

**14.1. Các thực thể bổ sung quan trọng**

| Thực thể | Trường cốt lõi | Bất biến / quan hệ |
| :---- | :---- | :---- |
| Category | category\_id, name\_vi, active, changed\_by, changed\_at | Admin quản trị; không xóa liên kết lịch sử |
| InventoryItem | item\_id, seller\_id, inventory\_mode, category\_id, brand, serial, quantity, condition | Một Item thuộc đúng 1 kho; serial→qty=1 |
| Consignment | consignment\_id, seller\_id, item\_id, mode, status, version | ONLINE / PREMIUM; trạng thái có audit |
| Appraisal | appraisal\_id, consignment\_id, stage, assessed\_market\_value, notes, staff\_id | Preliminary khác Final; Premium final sau inspection |
| PhysicalReceipt | receipt\_id, consignment\_id, received\_at, received\_by, condition\_snapshot | Premium evidence hàng vật lý |
| InspectionReport | report\_id, consignment\_id, photos, findings, inspected\_by, inspected\_at | Chứng minh đã kiểm tra trực tiếp |
| PricingProposal | proposal\_id, version, assessed\_market\_value, starting, reserve, buy\_now, seller\_decision | Không accept version cũ; Reserve bắt buộc |
| FeeQuote | quote\_id, mode, tier, basis\_value, inspection\_fee, service\_fee, policy\_version | Cơ sở là Staff final assessed; số tiền policy cần xác minh |
| FeePayment | fee\_payment\_id, quote\_id, status, provider\_ref, paid\_at | PAID là điều kiện schedule |
| AuctionLot | auction\_id, consignment\_id, start\_at, end\_at, status, winner\_id | Một Event/1 Lot MVP |
| DepositLock | lock\_id, buyer\_id, auction\_id, amount, state, ledger\_ref | Không simultaneous locked/refunded/forfeited |
| AuctionOutcome | outcome\_id, auction\_id, winning\_bid, due\_at, result, default\_reason | Không promote bidder 2 |
| StockReservation | reservation\_id, buyer\_id, order\_id, item\_id, qty, created\_at, expires\_at, status | TTL 15 phút không reset |
| PaymentAttempt | attempt\_id, order\_id, provider\_txn, status, callback\_at | Nhiều attempt/Order; idempotency |
| RefundRecord | refund\_id, order\_id, payment\_id, amount, reason, state, processed\_by | Không double simulated refund |
| Claim/Moderation Audit | case\_id, assignee\_id, decision, reason, happened\_at, before/after | Truy vết ai đã quyết định |

**14.2. API nhóm chính — mapping tham chiếu, không phải trạng thái đã code**

| Nhóm | API tham chiếu | BR / Use Case |
| :---- | :---- | :---- |
| Seller/Item | POST /seller/items; POST /seller/consignments | ITEM/INV/UC-16/17 |
| Staff moderation | GET /staff/consignments; POST /staff/consignments/{id}/claim; POST /release | MOD/UC-18 |
| Premium | POST /staff/consignments/{id}/preliminary-appraisal; /physical-receipt; /inspection | PREM/UC-17 |
| Pricing | POST /staff/consignments/{id}/final-pricing; POST /seller/consignments/{id}/decision | PRICE/FEE/UC-16/17 |
| Fee | POST /seller/consignments/{id}/fees/checkout | FEE-01 |
| Auction | POST /staff/auctions; POST /auctions/{id}/bids; POST /auctions/{id}/buy-now | AUC/BID/BUY |
| Wallet | POST /auctions/{id}/deposit-locks; GET /me/wallet/transactions | DEP/WIN |
| VNPAY checkout | POST /orders; POST /orders/{id}/payments/vnpay; POST /webhooks/vnpay | RES/PAY/UC-20 |
| Order confirm | POST /seller/orders/{id}/confirm; POST /seller/orders/{id}/reject | ORDER-02/UC-21 |
| Refund | GET /refunds/{id} (+ thao tác service có kiểm soát) | REF-01/UC-22 |
| Shipping | POST /orders/{id}/shipments; POST /webhooks/ghn | SHIP |
| Admin | PATCH /admin/users/{id}/roles; GET /admin/financial-reports | SEC/ADMIN |

**14.3. Ma trận truy vết quyết định → module → test**

| Decision | Service / Entity | Use Case | Acceptance Criteria |
| :---- | :---- | :---- | :---- |
| DEC-05-01 | Order \+ Scheduler | UC-21 | AC-05-30/31 |
| DEC-05-02 | StockReservation \+ PaymentAttempt | UC-20 | AC-05-26/29 |
| DEC-05-03 | RefundRecord | UC-22 | AC-05-37/38 |
| DEC-05-04/05 | Consignment \+ Receipt \+ Inspection | UC-16/17 | AC-05-09/11 |
| DEC-05-06/07/08 | Appraisal \+ Proposal \+ FeeQuote | UC-16/17 | AC-05-11/14 |
| DEC-05-09 | AuctionOutcome \+ WalletLedger | UC-19 | AC-05-23/25 |
| DEC-05-10 | AuctionLot \+ Bid | UC-07/08 (v0.3) | AC-05-16/22 |
| DEC-05-11/12 | Category \+ Item \+ Inventory | UC-02 (v0.3) | AC-05-03/08 |
| DEC-05-16 | RBAC \+ Staff Dashboard | UC-18 | AC-05-39/40 |

**15\. OPEN DECISIONS, GAP LOG & ĐỀ NGHỊ CHỐT**

| Mã | P | Cần quyết định | Owner đề nghị | Giữ an toàn cho MVP |
| :---- | :---- | :---- | :---- | :---- |
| OD-01 | P0 | Biểu phí dịch vụ 3 tiers Online/Premium: ngưỡng, số tiền, cách tính, VAT/đơn vị | PO/BA | Không hardcode; FeeQuote configurable, cần policy version |
| OD-02 | P0 | Mức phí kiểm định Premium đã công bố trước khi nhận hàng; phí hoàn gửi và deadline trả hàng khi Seller rút | PO/Operations | Không thu remainder Premium; giữ logic riêng cho inspection fee |
| OD-03 | P0 | Chính sách cọc min 5.000.000, round 1.000.000 có áp dụng cùng 10% không? | PO/Finance | Dùng 10% baseline hiện tại; giữ flag TBD cho sàn/làm tròn |
| OD-04 | P1 | Quyền xem PII khi giao hàng: chính xác field nào Buyer/Seller/Staff được xem | PO/Security | Dùng least privilege và Paddle công khai |
| OD-05 | P1 | Khung thời gian AUCTION min/max, giới hạn số lần 3 phút anti-snipe | PO/Staff | Không tự áp min 1h/max 30d/cap 12 nếu chưa duyệt |
| OD-06 | P1 | Thay đổi Reserve bao nhiêu lần; phương án giá mới có hết hạn trong bao lâu? | PO/Staff | Version proposal, auditable; số lượt TBD |
| OD-07 | P1 | Phí xử lý khi Seller rút sau khi accept hoặc đã thanh toán | PO/Finance | Không suy từ quy tắc rút trước accept |
| OD-08 | P1 | Nhận hàng Premium có insurance/bảo hiểm, trách nhiệm hư hại/mất mát và custody | PO/Operations | Tạo Incident, chứng cứ; ngăn lên lịch nếu pending |
| OD-09 | P1 | Staff FIFO bắt buộc hay điều chỉnh theo rủi ro/SLA; claim timeout | PO/Staff | Queue default FIFO là hướng thiết kế |
| OD-10 | P1 | Seller sửa giá/ảnh/quantity nào phải re-review, trạng thái public xử lý thế nào | PO/Staff | Không sửa dữ liệu đang giữ; audit modification |
| OD-11 | P1 | Phân xử khi VNPAY callback success sau reservation expiry | BA/BE | Thiết kế pending verification, không release mù |
| OD-12 | P1 | Return shipping: ai chịu phí, deadline Buyer gửi, trường hợp hàng khác khi trả | PO/CSKH | Staff review thủ công, payout held |
| OD-13 | P2 | SLA lên lịch sau khi phí PAID và thời gian tối thiểu trước start | PO/Staff | Staff schedule sau kiểm duyệt; số cụ thể TBD |
| OD-14 | P2 | Ngưỡng reputation hạn chế Bid/đăng bán; cơ chế appeal | PO/Admin | Giữ điểm đã chốt, chưa khóa role theo ngưỡng |
| OD-15 | P2 | Tên hiển thị Akatsuki/Nexus trong documents/API/UI sau rebrand | PO/FE | Không đổi dữ liệu kỹ thuật vô điều kiện |

**15.1. BA handover checklist**

•  PO/BA gắn trạng thái \[CHỐT\]/\[CẦN CHỐT\] vào mọi Decision và Business Rule; không sao chép nhãn từ phần v0.3 mà không đối chiếu override.

•  Developer chuyển các guard P0 thành validation tại service layer và các bài test cạnh tranh, không chỉ disable nút FE.

•  QA lập test cho callback trùng, race condition, refund trùng, job chạy nhiều lần, thời điểm 30 phút/15 phút/24 giờ và anti-sniping.

•  UI/UX dùng tiếng Việt, hiển thị rõ Online/Premium, trạng thái định giá/phí, các mốc giao hàng/return và Paddle ẩn danh.

•  Staff/Operations xác nhận lưu trữ bằng chứng inspection, xác nhận Physical Receipt, quyền ra quyết định và nhật ký tác nghiệp.

•  Admin chốt biểu phí, ngưỡng, cấu hình và người được quyền xem doanh thu toàn sàn.

•  Đối chiếu mọi endpoint với code hiện tại trước khi đánh dấu Đã triển khai, có Integration Test và bằng chứng QA.

**15.2. Ghi chú chuyển tiếp sang nguyên văn v0.3**

Phần II dưới đây là toàn bộ nội dung của file “Nexus\_Dac\_ta\_Nghiep\_vu\_Tong\_the\_Sieu\_chi\_tiet\_v0.3.docx” được kế thừa theo đúng thứ tự đoạn văn, bảng và cấu trúc tài liệu, không tóm lược. Một số câu lịch sử còn ghi phiên bản 0.2 hoặc trạng thái “chưa chốt”; đó là snapshot của thời điểm phát hành, không phải kết luận mới. Khi triển khai, tra Bảng 0.4 và Decision Register tại Phần I trước.

**PHẦN II \| BẢN GỐC V0.3 – NGUYÊN VĂN**

Phần I v0.5 có ưu tiên khi có mâu thuẫn.

# **NEXUS**

# **ĐẶC TẢ NGHIỆP VỤ TỔNG THỂ**

Business Analysis Specification · Phiên bản 0.2 · 02/11/2026

Nền tảng Marketplace: Bán trực tiếp (Fixed-price) & Đấu giá (Auction)

Tài liệu độc lập được biên soạn từ các quyết định và trao đổi nghiệp vụ trực tiếp với chủ dự án; không lấy nội dung từ tài liệu dự án khác.

PHẠM VI: YÊU CẦU NGHIỆP VỤ / KHÔNG PHẢI XÁC NHẬN TÍNH NĂNG ĐÃ CODE

# **Kiểm soát phiên bản**

| Phiên bản | Ngày | Nội dung |
| :---- | :---- | :---- |
| **0.2** | 02/11/2026 | Đặc tả chi tiết các nghiệp vụ đã thống nhất; phân tách quyết định và đề xuất; bổ sung Use Cases, State Transitions, Acceptance Criteria, Traceability, Open Questions. |

# **Quy ước đọc**

| Nhãn | Ý nghĩa |
| :---- | :---- |
| **ĐÃ CHỐT** | Quy tắc đã được người dùng lựa chọn hoặc xác nhận rõ. |
| **ĐỀ XUẤT** | Quy tắc hợp lý cho MVP nhưng chưa được xác nhận cuối cùng. |
| **CẦN CHỐT** | Có nhiều phương án hoặc điều kiện chưa được quyết định. |
| **NGOÀI MVP** | Chưa yêu cầu triển khai ở phạm vi hiện tại. |

Lưu ý: Các trạng thái kỹ thuật, tên bảng và cách triển khai API trong tài liệu là thiết kế tham khảo. Các nghiệp vụ đã chốt không tự động chứng minh chức năng tương ứng đã tồn tại trong mã nguồn.

# **Mục lục nội dung**

01\. Tổng quan & phạm vi

02\. Actor & phân quyền

03\. Đăng ký, xác minh email và Seller onboarding

04\. Danh mục, kho hàng & tạo sản phẩm

05\. Kiểm duyệt & quản lý niêm yết

06\. Bán trực tiếp: Listing, Checkout, Order

07\. Thanh toán: VNPAY Demo, COD, Wallet

08\. Giao hàng GHN & Seller fulfillment

09\. Hủy đơn hàng

10\. Return & Refund, 7 ngày giữ tiền

11\. Đấu giá: Event, Lot, thẩm định

12\. Manual Bid, Reserve, Buy Now & Anti-sniping

13\. Cọc, người thắng & thanh toán đấu giá

14\. Reputation & thông báo

15\. State Machines & Invariants

16\. Use Cases chi tiết

17\. Acceptance Criteria & kiểm thử

18\. Ma trận truy vết nghiệp vụ

19\. Open Questions, rủi ro & ngoài phạm vi

20\. Checklist bàn giao BA

# **01\. Tổng quan & phạm vi**

Nexus là marketplace dành cho người mua và người bán, hỗ trợ hai cơ chế giao dịch: niêm yết giá cố định (Fixed-price) và đấu giá theo thời gian (Timed Auction). Nền tảng có Staff/CSKH kiểm duyệt và xử lý tình huống nghiệp vụ. Mục tiêu là MVP sinh viên có luồng nhất quán, có thể code và kiểm thử, không mô phỏng toàn bộ vận hành thương mại thực tế.

| Phạm vi | Trong MVP | Ngoài MVP / chưa chốt |
| :---- | :---- | :---- |
| **Fixed-price** | Đăng bán, checkout, COD/VNPAY demo, xác nhận đơn, GHN, hủy, đổi trả, giải ngân mô phỏng | Khuyến mại phức tạp, chia nhiều đợt thanh toán |
| **Auction** | Manual Bid, cọc, reserve, Buy Now, anti-sniping, kết quả thắng/thua | Auto/Proxy Bid; nhiều Lot trong một Event |
| **Account** | Đăng ký, OTP email, xác minh danh tính Seller theo quy trình | Kết nối eKYC thương mại đầy đủ nếu nhóm chưa tích hợp |
| **Operations** | Moderation, CSKH xử lý yêu cầu, lịch sử, uy tín | Đối soát ngân hàng/pháp lý/vận hành tài chính thực |

# **02\. Actor & phân quyền**

| Actor | Trách nhiệm / quyền chính |
| :---- | :---- |
| **Guest** | Xem thông tin công khai; đăng ký tài khoản. |
| **Buyer** | Đặt hàng; thanh toán VNPAY/COD; tham gia đấu giá; gửi hủy đơn, trả hàng/hoàn tiền; theo dõi lịch sử. |
| **Seller** | Xác minh danh tính; thêm và quản lý kho; đăng bán; gửi hàng đấu giá; xác nhận/hủy đơn; giao GHN; theo dõi thu nhập. |
| **Staff / Moderator** | Duyệt sản phẩm; thẩm định, thiết lập thông tin đấu giá; duyệt hoặc từ chối yêu cầu nghiệp vụ được phân quyền. |
| **CSKH** | Xem xét Return & Refund, tranh chấp và chứng cứ; ra quyết định thủ công trong MVP. |
| **Admin** | Quản lý người dùng, vai trò, cấu hình và giám sát hệ thống theo quyền được cấp. |
| **Hệ thống** | OTP, timer, tự động xác nhận, đóng đấu giá, giữ/hoàn cọc, cập nhật trạng thái. |
| **GHN / VNPAY** | Dịch vụ bên ngoài: vận chuyển và thanh toán demo. |

Ranh giới Staff/Admin/CSKH cụ thể chưa được phê duyệt đầy đủ: không mặc định tất cả Staff có thể thay đổi tiền, điểm uy tín hay kết quả đấu giá.

# **03\. Đăng ký, xác minh email và Seller onboarding**

## **3.1 Email OTP khi đăng ký**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **AUTH-01** | Đăng ký tài khoản yêu cầu xác minh email bằng OTP trước khi kích hoạt sử dụng chức năng chính. | Đã chốt |
| **AUTH-02** | OTP chỉ được xác thực thành công một lần. | Đã chốt |
| **AUTH-03** | Email đã xác minh không được đăng ký thành tài khoản thứ hai. | Đã chốt |
| **AUTH-04** | OTP 6 chữ số, hiệu lực 5 phút. | ĐỀ XUẤT |
| **AUTH-05** | Gửi lại OTP sau 60 giây; OTP cũ vô hiệu khi cấp mã mới. | ĐỀ XUẤT |
| **AUTH-06** | Sai OTP 5 lần phải yêu cầu mã mới. | ĐỀ XUẤT |

Luồng: Guest nhập dữ liệu → hệ thống kiểm tra email trùng → tạo đăng ký chưa xác minh → gửi OTP → người dùng nhập OTP → kiểm tra hợp lệ/hết hạn → kích hoạt. Trạng thái xác minh email phải độc lập với trạng thái khóa tài khoản.

## **3.2 Seller onboarding**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **SELL-ON-01** | Người dùng chỉ được sử dụng chức năng Seller sau khi xác minh danh tính thành công. | Đã chốt |
| **SELL-ON-02** | Bất kỳ người dùng đủ điều kiện xác minh danh tính đều có thể trở thành Seller; không mặc định cần duyệt thủ công từng tài khoản. | Đã chốt |
| **SELL-ON-03** | Hình thức eKYC tự động, kiểm tra trùng danh tính và số lần thử lại là phương án thiết kế; mức tích hợp thực tế cần xác nhận. | CẦN CHỐT |

Luồng dự kiến: Register → Verify Email → Identity Verification → Seller Service Granted. Thất bại: thông báo và cho phép thử lại hoặc chuyển xử lý ngoại lệ theo phạm vi MVP.

# **04\. Danh mục, kho hàng & tạo sản phẩm**

## **4.1 Phân luồng kho**

Seller có thể thêm hàng vào kho bán trực tiếp hoặc hàng ký gửi đấu giá. Hai luồng được quản lý riêng, không tự động chuyển đổi qua lại. Không được dùng cùng một đơn vị tồn kho để đồng thời thực hiện hai giao dịch.

| Thuộc tính | Kho bán trực tiếp | Hàng ký gửi đấu giá |
| :---- | :---- | :---- |
| **Hình ảnh** | Bước đầu tiên: thêm ảnh sản phẩm | Bước đầu tiên: thêm ảnh sản phẩm |
| **Tên** | Bắt buộc | Bắt buộc |
| **Danh mục** | Chọn danh mục hệ thống | Chọn danh mục hệ thống |
| **Brand** | Không bắt buộc | Theo mẫu đăng ký |
| **Số lượng** | Bắt buộc | Thường 1 đối với hàng có định danh riêng |
| **Mô tả** | Bắt buộc; có giới hạn ký tự min/max cần chốt | Bắt buộc |
| **Condition** | Có thể không bắt buộc với hàng mới/đồng nhất; cần khi bán hàng cũ có tình trạng cụ thể | Bắt buộc |
| **Kiểm duyệt** | Bắt buộc trước khi bán | Bắt buộc trước khi lên đấu giá |

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **INV-01** | Sản phẩm mới tạo phải ở trạng thái chờ kiểm duyệt, chưa công khai giao dịch. | Đã chốt |
| **INV-02** | Danh mục do hệ thống quản lý; Seller lựa chọn từ danh mục có sẵn. | Đã chốt |
| **INV-03** | Brand có thể để trống đối với hàng bán trực tiếp. | Đã chốt |
| **INV-04** | Không cho phép bán vượt Available Stock. | Đã chốt |
| **INV-05** | Khi có đơn giữ hàng, lượng Reserved không còn là Available. | Đã chốt |
| **INV-06** | Giới hạn số ký tự tối thiểu/tối đa cho mô tả bán trực tiếp cần xác định con số cụ thể. | CẦN CHỐT |
| **INV-07** | Serial number tùy chọn; nếu nhập serial, quantity mặc định 1 và phải kiểm tra trường hợp trùng phù hợp. | ĐỀ XUẤT |
| **INV-08** | Tăng số lượng tồn của sản phẩm đang bán: Seller được cập nhật trực tiếp hay phải duyệt lại? | CẦN CHỐT |

## **4.2 Tồn kho và điều chỉnh trạng thái**

Phân biệt: Available (có thể mua), Checkout Reserved (giữ tạm khi thanh toán), Order Reserved (đã gắn đơn), Sold (đã bán). Các trạng thái Out of Stock và Paused khác nhau: Out of Stock là không còn hàng khả dụng; Paused là Seller chủ động tạm ngừng bán. Seller bán trên nhiều nền tảng nên tồn kho Nexus không mặc nhiên phản ánh toàn bộ hàng thực tế.

Nếu Seller phát hiện hết hàng ở nơi khác, phải có cách tạm dừng bán và xử lý đơn đã phát sinh; không được tự động khôi phục Available khi hàng thực tế không tồn tại.

# **05\. Kiểm duyệt & quản lý niêm yết**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **MOD-01** | Tất cả sản phẩm mới phải được kiểm duyệt trước khi hiển thị chính thức cho Buyer. | Đã chốt |
| **MOD-02** | Staff có thể phê duyệt, từ chối hoặc yêu cầu Seller sửa thông tin. | Đã chốt |
| **MOD-03** | Sản phẩm bị từ chối/yêu cầu chỉnh sửa cần hiển thị lý do cho Seller. | Đã chốt |
| **MOD-04** | Sửa thông tin trọng yếu của sản phẩm đã duyệt có bắt buộc kiểm duyệt lại hay không? | CẦN CHỐT |
| **MOD-05** | Quyền xóa sản phẩm có đơn đang xử lý: chỉ nên ẩn/khóa niêm yết, không xóa lịch sử giao dịch. | ĐỀ XUẤT |

Đối với hàng đấu giá: Staff/Moderator tham gia thẩm định giá và thiết lập lịch; Seller không tự quyết định toàn bộ thông số phiên đấu giá. Phân biệt duyệt sản phẩm với duyệt lịch đấu giá.

# **06\. Bán trực tiếp: Listing, Checkout, Order**

## **6.1 Nguyên tắc**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **FP-01** | Nexus hỗ trợ Fixed-price song song Auction. | Đã chốt |
| **FP-02** | Buyer chọn một trong hai phương thức: VNPAY demo hoặc COD. | Đã chốt |
| **FP-03** | VNPAY thanh toán khi Checkout; COD thanh toán khi nhận hàng. | Đã chốt |
| **FP-04** | Seller xác nhận hoặc từ chối đơn; lý do từ chối cần được lưu và thông báo. | Đã chốt |
| **FP-05** | Hệ thống tự xác nhận sau 30 phút nếu Seller không phản hồi là phương án đang thảo luận, chưa chốt cuối. | CẦN CHỐT |
| **FP-06** | Giữ tạm stock trước khi hoàn tất thanh toán VNPAY để tránh hai Buyer cùng mua đơn vị cuối. | ĐỀ XUẤT |

## **6.2 Tình huống vận hành**

* Đơn VNPAY: chỉ chuyển sang chờ Seller xác nhận khi kết quả thanh toán đã được xác thực.  
* Đơn COD: tạo đơn và giữ hàng mà chưa có tiền thanh toán; không được đánh dấu Paid tại bước đặt hàng.  
* Seller từ chối do hết hàng: hủy đơn, thông báo lý do; hoàn tiền nếu đã trả trước; kiểm tra trạng thái tồn kho thực tế.  
* Tự xác nhận sau 30 phút (nếu chốt): đồng hồ 48/72 giờ bàn giao tính từ thời điểm xác nhận, kể cả xác nhận tự động.

# **07\. Thanh toán: VNPAY Demo, COD, Wallet**

| Cơ chế | Luồng chính | Điều cần bảo đảm |
| :---- | :---- | :---- |
| **VNPAY Sandbox** | Buyer chọn VNPAY → thanh toán demo → thành công/thất bại → cập nhật Payment | Không đánh dấu Paid trước khi xác thực; không tạo thanh toán trùng |
| **COD qua GHN** | Buyer chọn COD → Seller gửi hàng → GHN thu tiền khi giao | Chưa thu tiền thì Payment chưa Paid |
| **Nexus Wallet** | Số dư khả dụng, tiền cọc đấu giá, tiền hoàn cọc | Không cộng/trừ cọc hai lần; ghi nhận lịch sử |
| **Refund mô phỏng** | Đơn hủy/return hợp lệ → cập nhật trạng thái hoàn tiền demo | Không tuyên bố chuyển tiền ngân hàng thực tế |

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **PAY-01** | VNPAY chỉ dùng cho kiểm thử/demo; không yêu cầu đối soát ngân hàng thực tế. | Đã chốt |
| **PAY-02** | COD là phương thức thanh toán của Fixed-price thông qua GHN. | Đã chốt |
| **PAY-03** | Payment Status được quản lý riêng với Order Status. | Đã chốt |
| **PAY-04** | Không ghi nhận giao dịch thanh toán thành công hai lần do callback trùng. | Đã chốt |
| **PAY-05** | Hình thức hoàn tiền demo: cập nhật ví Nexus, trạng thái Refund, hay mô phỏng trả về nguồn thanh toán cần thống nhất cho UI và test. | CẦN CHỐT |

# **08\. Giao hàng GHN & Seller fulfillment**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **SHIP-01** | Nexus tích hợp GHN API để tạo và theo dõi vận đơn. | Đã chốt |
| **SHIP-02** | Seller có 48 giờ thông thường để bàn giao hàng; tối đa 72 giờ. | Đã chốt |
| **SHIP-03** | Chỉ tính là đã bàn giao khi GHN thực sự xác nhận nhận hàng, không chỉ khi tạo vận đơn. | Đã chốt |
| **SHIP-04** | Quá 48 giờ: cảnh báo Seller và có thể áp dụng xử lý uy tín nhẹ; quá 72 giờ không bàn giao: hủy đơn, hoàn Buyer nếu đã thanh toán, xử lý vi phạm Seller. | Đã chốt |
| **SHIP-05** | Đối với hàng ký gửi trực tiếp đã ở kho Nexus, Nexus chịu trách nhiệm bàn giao thay Seller. | Đã chốt |

Điểm bắt đầu thời hạn: Fixed-price từ lúc đơn được xác nhận; Auction từ khi người thắng thanh toán thành công. Thời gian tính liên tục (72 giờ tổng cộng, không phải 48 \+ 72). Lỗi vận chuyển sau khi GHN đã nhận đúng hạn không tự động quy cho Seller.

# **09\. Hủy đơn hàng**

## **9.1 Buyer cancellation**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **CAN-01** | Buyer có thể gửi yêu cầu hủy kèm lý do trước khi GHN nhận hàng. | Đã chốt |
| **CAN-02** | Seller xem xét và có quyền đồng ý hoặc từ chối theo lý do và tình trạng chuẩn bị. | Đã chốt |
| **CAN-03** | Khi Seller chấp nhận yêu cầu hợp lệ, hủy đơn và không trừ điểm uy tín Buyer/Seller. | Đã chốt |
| **CAN-04** | Nếu Buyer đã thanh toán Online, hoàn đủ 100% số tiền đã thanh toán; COD chưa thu không cần hoàn. | Đã chốt |
| **CAN-05** | Sau khi GHN xác nhận đã nhận hàng, không cho hủy theo quy trình hủy đơn thông thường. | Đã chốt |
| **CAN-06** | Trong thời gian chờ Seller quyết định hủy, tạm chặn xác nhận bàn giao hàng trên Nexus để tránh xung đột. | ĐỀ XUẤT |

## **9.2 Seller cancellation**

Seller có thể chủ động đề nghị/hủy đơn trước khi GHN nhận hàng trong giai đoạn chuẩn bị; phải có lý do và thông báo Buyer. Nếu lỗi Seller (hết hàng do quản lý sai, không thể giao) có thể áp dụng trừ điểm uy tín theo chính sách. Không phạt khi lỗi hệ thống hoặc bất khả kháng đã xác minh.

Mức \-10 cho Seller hủy không chính đáng đã được thảo luận trong khung Reputation, nhưng điều kiện áp dụng chính xác cho từng lý do vẫn cần chuẩn hóa.

# **10\. Return & Refund, 7 ngày giữ tiền**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **RET-01** | Buyer có 7 ngày kể từ lúc GHN xác nhận giao thành công để gửi Return & Refund Request. | Đã chốt |
| **RET-02** | Chỉ tiếp nhận các lý do hợp lệ: sai hàng, sai mô tả/tình trạng, hư hỏng/lỗi khi nhận, thiếu sản phẩm hoặc phụ kiện đã cam kết. | Đã chốt |
| **RET-03** | Không chấp nhận trả hàng chỉ vì Buyer đổi ý, đặt nhầm hoặc không còn thích sản phẩm. | Đã chốt |
| **RET-04** | Lỗi đã mô tả rõ trước khi mua không mặc nhiên được coi là sai mô tả. | Đã chốt |
| **RET-05** | Buyer cung cấp lý do, mô tả và bằng chứng. | Đã chốt |
| **RET-06** | Staff/CSKH xem xét thủ công và chấp nhận hoặc từ chối kèm lý do. | Đã chốt |
| **RET-07** | Yêu cầu hợp lệ đang xử lý làm tạm dừng giải ngân Seller, kể cả khi đã qua ngày thứ 7\. | Đã chốt |
| **RET-08** | Yêu cầu được chấp nhận: Buyer gửi trả hàng, xác nhận hàng trả về, sau đó hoàn tiền. | Đã chốt |
| **RET-09** | Hết 7 ngày không có yêu cầu đang xử lý: đơn đủ điều kiện hoàn tất và giải ngân Seller. | Đã chốt |
| **RET-10** | Chính sách áp dụng cho cả VNPAY và COD. | Đã chốt |
| **RET-11** | Ai chịu phí vận chuyển trả hàng và thời hạn Buyer phải gửi trả sau khi duyệt: Staff xử lý thủ công hoặc cần chốt một quy tắc đơn giản. | CẦN CHỐT |

Ví dụ: GHN giao ngày 01/11 10:00 → thời hạn 7 ngày kết thúc 08/11 10:00. Buyer mở yêu cầu ngày 07/11; Staff xử lý ngày 10/11: tiền vẫn bị giữ vì yêu cầu được gửi đúng hạn.

# **11\. Đấu giá: Event, Lot, thẩm định**

MVP: 01 Auction Event \= 01 Auction Lot. Cấu trúc dữ liệu có thể giữ khả năng mở rộng nhiều Lot sau này nhưng không bắt buộc giao diện/luồng multi-Lot hiện tại.

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **AUC-01** | Nexus chỉ hỗ trợ đấu giá theo thời gian với Manual Bid; không có Auto/Proxy Bid. | Đã chốt |
| **AUC-02** | Reserve Price là bắt buộc. | Đã chốt |
| **AUC-03** | Buy Now Price là tùy chọn. | Đã chốt |
| **AUC-04** | Staff/Moderator thẩm định và thiết lập giá khởi điểm, bước giá, lịch bắt đầu/kết thúc; Seller đề xuất giá mong muốn. | Đã chốt |
| **AUC-05** | Seller cần xác nhận lại mức giá cuối do Staff thiết lập trước khi công khai phiên là phương án đã bàn, cần chốt mức bắt buộc. | CẦN CHỐT |
| **AUC-06** | Có hai hình thức: thẩm định online (Seller giữ hàng) và ký gửi trực tiếp (Nexus nhận hàng, có thể gắn nhãn xác minh). | ĐÃ CHỐT |
| **AUC-07** | Phí ký gửi trực tiếp và cách thu chưa được thống nhất. | CẦN CHỐT |

Phiên không đạt Reserve Price khi đóng: kết quả Unsold (không phải Cancelled); hoàn cọc tất cả người tham gia. Auction bị hủy vì lý do khác phải phân biệt với Unsold.

# **12\. Manual Bid, Reserve, Buy Now & Anti-sniping**

## **12.1 Quy tắc đặt giá**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **BID-01** | Buyer phải có tiền cọc tham gia Lot trước khi đặt Manual Bid hoặc Buy Now. | Đã chốt |
| **BID-02** | Bước tăng giá tối thiểu \= 5% Starting Price. | Đã chốt |
| **BID-03** | UI hỗ trợ lựa chọn tăng 5%, 10%, 15% và nhập số tiền tùy chỉnh; số tiền cuối phải đáp ứng Minimum Valid Bid. | Đã chốt |
| **BID-04** | Nếu bước tăng 5% nhỏ hơn 10.000đ: dùng đơn vị làm tròn 1.000đ; nếu từ 10.000đ trở lên: dùng đơn vị 10.000đ. | Đã chốt |
| **BID-05** | Minimum Valid Bid phải làm tròn lên; số tiền Buyer nhập được làm tròn xuống theo đơn vị tương ứng. | Đã chốt |
| **BID-06** | Chỉ Bid hợp lệ trong khoảng thời gian Lot đang Live mới được ghi nhận. | Đã chốt |
| **BID-07** | Trong 10 phút cuối, mỗi Bid hợp lệ cộng thêm 3 phút vào thời điểm kết thúc hiện tại (anti-sniping). | Đã chốt |
| **BID-08** | Buy Now được chấp nhận sẽ đóng Lot ngay; giá mua chính xác bằng Buy Now Price. | Đã chốt |
| **BID-09** | Bid nhập đạt/vượt Buy Now Price phải hiển thị xác nhận Buy Now thay vì ghi nhận Bid vượt ngưỡng. | Đã chốt |
| **BID-10** | Nếu nhiều Buyer Buy Now đồng thời, chỉ giao dịch được hệ thống chấp nhận đầu tiên thành công; mở hộp xác nhận không giữ quyền mua. | Đã chốt |

Ví dụ bước giá: Starting Price 150.000đ → 5% \= 7.500đ → Minimum Increment 8.000đ. Starting Price 350.000đ → 5% \= 17.500đ → Minimum Increment 20.000đ.

## **12.2 Quy tắc đóng Lot**

* Kết thúc thời gian và Highest Valid Bid ≥ Reserve Price: xác định Winner.  
* Kết thúc thời gian nhưng không đạt Reserve Price: Unsold; hoàn toàn bộ cọc.  
* Buy Now hợp lệ: đóng Lot tức thời, xác định Buyer mua ở đúng Buy Now Price.  
* Các thao tác đặt giá và Buy Now phải được kiểm tra tại server để không tạo hai người thắng.

# **13\. Cọc, người thắng & thanh toán đấu giá**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **DEP-01** | Participation Deposit \= 10% Starting Price, áp dụng cho Bid và Buy Now. | Đã chốt |
| **DEP-02** | Buyer thua được hoàn cọc về Available Balance trong Nexus Wallet ngay khi Lot kết thúc. | Đã chốt |
| **DEP-03** | Nếu Unsold, hoàn cọc cho tất cả Buyer đã tham gia. | Đã chốt |
| **DEP-04** | Tiền cọc Winner được khấu trừ vào số tiền cần thanh toán. | Đã chốt |
| **DEP-05** | Winner có 24 giờ để thanh toán phần còn lại. | Đã chốt |
| **DEP-06** | Nếu Winner không thanh toán do lỗi của mình: mất toàn bộ cọc, bị cảnh báo và trừ 20 Reputation Points. | Đã chốt |
| **DEP-07** | Cọc bị tịch thu chia 70% bồi thường Seller và 30% cho Nexus. | Đã chốt |
| **DEP-08** | Không tịch thu cọc nếu lỗi thanh toán thuộc Nexus hoặc nhà cung cấp thanh toán. | Đã chốt |
| **DEP-09** | Hoàn cọc/khấu trừ/tịch thu phải chống thực hiện trùng. | Đã chốt |
| **DEP-10** | Sau khi Winner không thanh toán: có mời người Bid thứ hai hay đóng Lot thất bại? | CẦN CHỐT |

Ví dụ: Starting Price 2.000.000đ → cọc 200.000đ. Winner mua giá 2.700.000đ → cần trả thêm 2.500.000đ trong 24 giờ. Nếu Winner vi phạm và mất cọc: Seller 140.000đ, Nexus 60.000đ (mô phỏng nghiệp vụ).

# **14\. Reputation & thông báo**

| ID | Business Rule | Phân loại |
| :---- | :---- | :---- |
| **REP-01** | Buyer và Seller có Reputation Score riêng, khởi điểm 100 điểm mỗi vai trò. | Đã chốt |
| **REP-02** | Giao dịch thành công: \+2 điểm theo vai trò tương ứng. | Đã chốt |
| **REP-03** | Hủy giao dịch không chính đáng: \-10 điểm. | Đã chốt |
| **REP-04** | Winner không thanh toán đúng hạn do lỗi Buyer: \-20 điểm. | Đã chốt |
| **REP-05** | Vi phạm nghiêm trọng: \-30 điểm. | Đã chốt |
| **REP-06** | Seller không bàn giao hàng nghiêm trọng: có thể \-20 điểm. | Đã chốt |
| **REP-07** | Phải lưu lý do, sự kiện, thời điểm và lịch sử thay đổi điểm. | Đã chốt |
| **REP-08** | Ngưỡng điểm dẫn đến cảnh báo, hạn chế Bid/đăng bán hoặc khóa tài khoản chưa chốt. | CẦN CHỐT |

Thông báo Seller: kết quả kiểm duyệt, thay đổi Bid cao nhất, Auction bắt đầu/kết thúc, đơn hàng và yêu cầu hủy, giao hàng, yêu cầu trả hàng, thay đổi điểm uy tín. Tách Notifications (cần chú ý) khỏi Activity History (nhật ký hành động). Dashboard chỉ thể hiện số liệu tổng quan, không thay thế màn hình quản lý chi tiết.

# **15\. State Machines & Invariants**

## **15.1 Fixed-price Order (đề xuất kỹ thuật)**

| From | Event / điều kiện | To | Ghi chú |
| :---- | :---- | :---- | :---- |
| **CHECKOUT** | VNPAY success / COD placed | PENDING\_CONFIRMATION | VNPAY fail không được vào trạng thái này |
| **PENDING\_CONFIRMATION** | Seller confirm hoặc auto-confirm nếu chốt | PREPARING | Bắt đầu đồng hồ bàn giao |
| **PENDING\_CONFIRMATION** | Seller reject / Buyer cancellation approved | CANCELLED | Hoàn tiền nếu prepaid |
| **PREPARING** | GHN carrier accepted | SHIPPING | Phải không có hủy đang được chấp nhận |
| **PREPARING** | Cancellation approved / timeout 72h | CANCELLED | Cập nhật Refund nếu đã thanh toán |
| **SHIPPING** | GHN delivered | DELIVERED | Bắt đầu 7 ngày |
| **DELIVERED** | 7 ngày qua, không tranh chấp mở | COMPLETED | Cho phép settlement |
| **DELIVERED** | Return request opened in window | DELIVERED \+ RETURN\_PENDING | Hold payout |
| **RETURN\_PENDING** | Staff approves \+ item returned | RETURNED\_REFUNDED | Hoàn tiền |
| **RETURN\_PENDING** | Staff rejects | DELIVERED / COMPLETED | Tùy thời điểm và điều kiện payout |

## **15.2 Payment / Refund (tách biệt Order)**

| Nhóm | Trạng thái gợi ý | Ý nghĩa |
| :---- | :---- | :---- |
| **Payment** | UNPAID / PENDING / PAID / HELD / SETTLED | COD khác VNPAY; SETTLED là tiền đã giải ngân |
| **Refund** | NONE / REFUND\_PENDING / REFUNDED / REFUND\_FAILED | CANCELLED không tự đồng nghĩa REFUNDED |
| **Return Request** | PENDING\_REVIEW / APPROVED / REJECTED / RETURNING / RETURNED | Yêu cầu riêng với Order |
| **Auction Lot** | DRAFT / UPCOMING / LIVE / ENDED / UNSOLD / CANCELLED | Kết thúc có winner cần payment 24h; trạng thái cụ thể cần mapping |

## **15.3 Business invariants**

* Một đơn vị hàng không được cùng lúc bán cho hai Buyer.  
* Một Lot chỉ có tối đa một Winner hợp lệ tại một thời điểm.  
* Một khoản cọc không thể đồng thời ở trạng thái Held và Refunded/Forfeited.  
* Đơn COD không được xem là Paid chỉ vì Seller xác nhận.  
* Return Request hợp lệ đang mở ngăn giải ngân.  
* Không có quyền hủy đơn thông thường sau khi GHN đã xác nhận nhận hàng.  
* Unsold khác Cancelled; DELIVERED khác COMPLETED; COMPLETED khác SETTLED.

# **16\. Use Cases chi tiết**

## **UC-01 — Đăng ký và xác minh OTP**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Actor** | Guest, Email Service |
| **Preconditions** | Email chưa xác minh bởi tài khoản khác |
| **Trigger** | Guest gửi biểu mẫu đăng ký |
| **Postconditions** | Tài khoản có email verified; có nhật ký sự kiện. |

### **Main Flow**

1. Kiểm tra dữ liệu và email trùng.  
2. Tạo đăng ký chưa kích hoạt; phát OTP qua email.  
3. Guest nhập OTP; hệ thống kiểm tra hiệu lực.  
4. Đúng OTP: đánh dấu email đã xác minh, kích hoạt tài khoản.

### **Alternative / Exception Flow**

* OTP sai/hết hạn: thông báo, không kích hoạt.  
* Gửi lại OTP: vô hiệu mã cũ nếu áp dụng cấu hình đề xuất.

### **Acceptance Criteria**

* Given OTP hợp lệ, When xác minh, Then tài khoản được kích hoạt.  
* Given OTP hết hạn, When xác minh, Then báo lỗi và không kích hoạt.

## **UC-02 — Seller thêm sản phẩm và gửi kiểm duyệt**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Actor** | Seller, Staff |
| **Preconditions** | Seller có quyền bán; dữ liệu hợp lệ |
| **Trigger** | Seller chọn thêm hàng vào kho bán hoặc hàng ký gửi |
| **Postconditions** | Item chỉ công khai khi duyệt thành công. |

### **Main Flow**

5. Seller chọn loại kho, tải ảnh trước.  
6. Nhập trường bắt buộc theo từng loại.  
7. Gửi yêu cầu; item ở Pending Moderation.  
8. Staff duyệt/từ chối/yêu cầu sửa, gửi thông báo.

### **Alternative / Exception Flow**

* Thiếu mô tả hoặc condition bắt buộc: không gửi được.  
* Item bị từ chối: Seller xem lý do và chỉnh sửa theo quyền.

### **Acceptance Criteria**

* Given item pending, When Buyer tìm kiếm, Then không thể mua.  
* Given staff approve, When listing hợp lệ, Then item có thể công khai.

## **UC-03 — Đặt đơn Fixed-price bằng VNPAY**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Actor** | Buyer, Seller, VNPAY demo |
| **Preconditions** | Item được duyệt; có hàng Available |
| **Trigger** | Buyer chọn Checkout VNPAY |
| **Postconditions** | Order có Payment PAID/HELD; stock reserved. |

### **Main Flow**

9. Kiểm tra tồn kho và tạo phiên checkout.  
10. Giữ tạm số lượng phù hợp.  
11. Buyer thanh toán VNPAY demo.  
12. Backend xác thực thành công và tạo/cập nhật Order chờ Seller.  
13. Seller nhận thông báo xác nhận.

### **Alternative / Exception Flow**

* Thanh toán thất bại/hủy: không chuyển Paid; giải phóng stock.  
* Callback trùng: không tạo đơn/thanh toán trùng.

### **Acceptance Criteria**

* Given payment failed, Then Order không ở PENDING\_CONFIRMATION đã thanh toán.  
* Given callback duplicated, Then chỉ ghi một lần.

## **UC-04 — Đặt đơn COD**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Actor** | Buyer, Seller, GHN |
| **Preconditions** | Item có hàng; địa chỉ nhận hợp lệ |
| **Trigger** | Buyer chọn COD |
| **Postconditions** | COD Order có trạng thái Order và Payment độc lập. |

### **Main Flow**

14. Kiểm tra Available Stock.  
15. Tạo Order và giữ số lượng.  
16. Payment UNPAID; Seller nhận đơn.  
17. Sau xác nhận, tạo vận đơn GHN; GHN thu tiền khi giao.

### **Alternative / Exception Flow**

* Seller từ chối: hủy đơn, không refund vì chưa thu COD.  
* Buyer không nhận hàng: cập nhật giao hàng thất bại và xử lý theo quy định.

### **Acceptance Criteria**

* Given COD placed, Then Payment vẫn UNPAID.

## **UC-05 — Buyer yêu cầu hủy trước khi GHN nhận hàng**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Actor** | Buyer, Seller |
| **Preconditions** | GHN chưa xác nhận nhận hàng |
| **Trigger** | Buyer nhập lý do và gửi yêu cầu |
| **Postconditions** | Order hủy hoặc tiếp tục hợp lệ, có lịch sử quyết định. |

### **Main Flow**

18. Nexus ghi nhận yêu cầu hủy.  
19. Seller xem lý do và chấp nhận/từ chối.  
20. Nếu chấp nhận: hủy đơn, không trừ uy tín hai bên.  
21. Nếu VNPAY prepaid: thực hiện refund demo 100%.

### **Alternative / Exception Flow**

* Seller từ chối: thông báo lý do và tiếp tục đơn.  
* GHN đã nhận hàng: không cho gửi yêu cầu hủy thông thường.

### **Acceptance Criteria**

* Given Seller accepts, Then both reputations unchanged.  
* Given GHN accepted parcel, Then cancellation request unavailable.

## **UC-06 — Return & Refund trong 7 ngày**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Actor** | Buyer, CSKH, Seller |
| **Preconditions** | GHN delivered; chưa quá 7 ngày |
| **Trigger** | Buyer chọn trả hàng và hoàn tiền |
| **Postconditions** | Refund hoặc tiếp tục hoàn tất và payout. |

### **Main Flow**

22. Buyer chọn lý do hợp lệ, cung cấp ảnh.  
23. Nexus ghi nhận request và hold payout.  
24. Staff/CSKH duyệt hoặc từ chối.  
25. Nếu duyệt: Buyer gửi hàng trả; xác nhận hàng về; refund.

### **Alternative / Exception Flow**

* Buyer đổi ý: từ chối theo chính sách.  
* Hết 7 ngày: không nhận yêu cầu mới.  
* Staff xử lý sau ngày thứ 7: request đúng hạn vẫn được giải quyết.

### **Acceptance Criteria**

* Given request submitted day 6, Then payout remains held on day 8\.  
* Given change-of-mind only, Then reject.

## **UC-07 — Tham gia đấu giá bằng Manual Bid**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Actor** | Buyer, Auction Service |
| **Preconditions** | Lot LIVE; Buyer đã nộp cọc |
| **Trigger** | Buyer nhập Bid |
| **Postconditions** | Lịch sử Bid hợp lệ và deadline nhất quán. |

### **Main Flow**

26. Tính Minimum Valid Bid từ Starting Price và Highest Bid.  
27. Kiểm tra số tiền và thời gian server.  
28. Ghi Bid hợp lệ; cập nhật Highest Bid.  
29. Nếu trong 10 phút cuối, cộng 3 phút vào deadline hiện tại.

### **Alternative / Exception Flow**

* Bid không hợp lệ: từ chối, không sửa Highest Bid.  
* Giá chạm Buy Now: yêu cầu xác nhận mua ngay.

### **Acceptance Criteria**

* Given valid bid in last 10m, Then deadline extends 3m.  
* Given bid below minimum, Then reject.

## **UC-08 — Buy Now và chốt Lot**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Actor** | Buyer, Auction Service |
| **Preconditions** | Lot LIVE; Buy Now Price được cấu hình; Buyer đã cọc |
| **Trigger** | Buyer xác nhận Buy Now |
| **Postconditions** | Một Winner, một giá Buy Now. |

### **Main Flow**

30. Kiểm tra Lot vẫn LIVE.  
31. Khóa thao tác chốt Lot ở backend.  
32. Chấp nhận giao dịch đầu tiên và đóng Lot.  
33. Ghi Winner và giá bằng đúng Buy Now Price.

### **Alternative / Exception Flow**

* Lot đã được Buyer khác mua: thông báo hết hiệu lực.  
* Chưa có cọc: yêu cầu tham gia/cọc trước.

### **Acceptance Criteria**

* Given two simultaneous buyers, Then exactly one succeeds.

## **UC-09 — Winner thanh toán Auction**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Actor** | Winner, Wallet, Payment Demo |
| **Preconditions** | Lot đã có Winner, chưa quá 24h |
| **Trigger** | Winner thanh toán |
| **Postconditions** | Payment và cọc được ghi đúng một lần. |

### **Main Flow**

34. Tính phải trả \= Winning Price \- Deposit.  
35. Winner thanh toán phần còn lại.  
36. Đánh dấu thanh toán thành công và kích hoạt fulfillment.

### **Alternative / Exception Flow**

* Quá 24h do lỗi Winner: tịch thu cọc, \-20 điểm, chia 70/30.  
* Lỗi nền tảng: không phạt tự động.

### **Acceptance Criteria**

* Given winner unpaid after 24h due to buyer, Then deposit forfeited once.

# **17\. Acceptance Criteria & kiểm thử**

| ID | Given | When | Then |
| :---- | :---- | :---- | :---- |
| **AC-AUTH-01** | Email chưa xác minh | Người dùng đăng nhập chức năng chính | Hệ thống yêu cầu xác minh email |
| **AC-INV-01** | Available \= 1 | Hai Buyer Checkout đồng thời | Tối đa một Buyer giữ thành công đơn vị hàng |
| **AC-FP-01** | Buyer COD đặt hàng | Seller chưa xác nhận | Payment chưa Paid |
| **AC-CAN-01** | GHN chưa nhận, Seller chấp nhận hủy | Buyer đã trả VNPAY | Order Cancelled, Refund 100% demo, không trừ uy tín |
| **AC-RET-01** | Đã giao 6 ngày | Buyer gửi khiếu nại hợp lệ | Hold payout, Staff có thể xử lý sau ngày 7 |
| **AC-RET-02** | Buyer chỉ đổi ý | Gửi Return Request | Từ chối theo chính sách |
| **AC-AUC-01** | Lot kết thúc, không đạt Reserve | Hệ thống chốt | Unsold, hoàn cọc tất cả |
| **AC-BID-01** | Bid hợp lệ còn 9 phút | Server ghi Bid | Deadline cộng 3 phút |
| **AC-BUY-01** | Hai Buy Now đồng thời | Server xử lý | Chỉ một Winner |
| **AC-DEP-01** | Winner không trả trong 24h do lỗi mình | Hệ thống xử lý | Forfeit 100% deposit, chia 70/30, \-20 điểm |

# **18\. Ma trận truy vết nghiệp vụ**

| Epic / Feature | Business Rules | Use Cases | Acceptance Criteria |
| :---- | :---- | :---- | :---- |
| **Registration / OTP** | AUTH | UC-01 | AC-AUTH-01 |
| **Seller & Inventory** | SELL-ON, INV, MOD | UC-02 | AC-INV-01 |
| **Fixed-price Checkout** | FP, PAY | UC-03, UC-04 | AC-FP-01 |
| **Cancellation** | CAN | UC-05 | AC-CAN-01 |
| **Return & Refund** | RET | UC-06 | AC-RET-01, AC-RET-02 |
| **Auction Bid / Buy Now** | AUC, BID | UC-07, UC-08 | AC-AUC-01, AC-BID-01, AC-BUY-01 |
| **Auction Payment / Deposit** | DEP, REP | UC-09 | AC-DEP-01 |
| **GHN Fulfillment** | SHIP | UC-03, UC-04, UC-06 | Bổ sung test theo tracking |

# **19\. Open Questions, rủi ro & ngoài phạm vi**

| Mã | Câu hỏi cần chốt | Mức ưu tiên |
| :---- | :---- | :---- |
| **OQ-01** | Seller tự xác nhận hay auto-confirm sau 30 phút? | P0 |
| **OQ-02** | Giữ tạm stock ở Checkout VNPAY bao lâu? | P0 |
| **OQ-03** | Refund demo thể hiện qua Wallet hay Payment record? | P0 |
| **OQ-04** | Seller phải xác nhận giá thẩm định đấu giá trước khi lên lịch? | P1 |
| **OQ-05** | Winner không thanh toán: đóng Lot hay mời người Bid kế tiếp? | P1 |
| **OQ-06** | Thời hạn gửi trả hàng sau khi Staff duyệt và phí trả hàng? | P1 |
| **OQ-07** | Ngưỡng Reputation hạn chế Buyer/Seller? | P1 |
| **OQ-08** | Mô tả sản phẩm bán trực tiếp giới hạn min/max bao nhiêu ký tự? | P1 |
| **OQ-09** | Sửa sản phẩm đã duyệt / bổ sung tồn kho có duyệt lại? | P1 |
| **OQ-10** | Mô phỏng eKYC Seller hay tích hợp dịch vụ thực? | P1 |
| **OQ-11** | Phí ký gửi trực tiếp, nhãn xác minh và trách nhiệm vận chuyển chi tiết? | P2 |

## **Ngoài phạm vi MVP**

* Auto Bid / Proxy Bid; Auction Event chứa nhiều Lot.  
* Đối soát ngân hàng VNPAY, COD thực tế và hoàn tiền ngân hàng thực.  
* Tự động phân xử tranh chấp bằng thuật toán.  
* Hệ thống chống gian lận nâng cao, phát hiện nhiều tài khoản theo hành vi.  
* Các cơ chế phí, thuế, hợp đồng thương mại ngoài nhu cầu demo.

# **20\. Checklist bàn giao BA**

☐ Mọi Business Rule đã chốt có ID, mô tả rõ Actor/Trigger/Condition/Outcome.

☐ Các đề xuất chưa chốt không được viết thành hành vi bắt buộc trong User Story.

☐ Order, Payment, Shipment, Return Request, Auction Lot và Deposit có State Machine riêng.

☐ Các sự kiện GHN/VNPAY demo không gây cập nhật trạng thái trùng.

☐ Mọi quyết định của Staff/Seller liên quan hủy/duyệt có lý do và lịch sử.

☐ Use Case có Main Flow, Alternative Flow, Exception Flow và Acceptance Criteria.

☐ Developer/Tester có thể kiểm thử không cần suy đoán các điều kiện chuyển trạng thái.

☐ Tài liệu được nhóm review và phê duyệt trước khi gắn nhãn Baseline chính thức.

KẾT THÚC — Nexus Business Analysis Specification v0.2

# **PHẦN MỞ RỘNG — ĐẶC TẢ NGHIỆP VỤ TỔNG THỂ CHI TIẾT**

Phần này mở rộng tài liệu v0.2 thành một Business Analysis Master Specification: tích hợp BRD, Business Rules, Use Case, State Transitions, Exception Handling, Data Dictionary, Non-functional Requirements, Traceability và Decision Log. Tất cả nội dung thuộc thiết kế nghiệp vụ Nexus do chủ dự án xây dựng qua thảo luận. Các đề xuất không được xem là yêu cầu đã chốt.

# **21\. Business Context & Value Chain**

| Giai đoạn | Buyer | Seller | Staff/CSKH | Hệ thống |
| :---- | :---- | :---- | :---- | :---- |
| **Onboarding** | Đăng ký, xác minh email | Xác minh điều kiện bán | Xử lý ngoại lệ nếu có | Quản lý OTP, quyền |
| **Catalog** | Xem sản phẩm đã duyệt | Tạo hàng theo kho | Kiểm duyệt nội dung | Lưu hồ sơ, lịch sử |
| **Commerce** | Checkout, thanh toán | Xác nhận, đóng gói | Hỗ trợ ngoại lệ | Giữ tồn, tạo đơn, ghi tiền |
| **Auction** | Cọc, bid, Buy Now | Gửi hàng/đề xuất giá | Thẩm định, lên lịch | Xác định Winner, hoàn cọc |
| **Fulfillment** | Theo dõi GHN | Bàn giao GHN | Hỗ trợ khiếu nại | Đồng bộ tracking |
| **After-sales** | Hủy, trả hàng | Phản hồi, nhận hoàn | Xét duyệt tranh chấp | Giữ tiền, hoàn/giải ngân |

# **22\. Business Capabilities & Scope Boundary**

| Capability | In Scope MVP | Future / Không tự suy diễn |
| :---- | :---- | :---- |
| **Account** | Email OTP, quyền Buyer/Seller, trạng thái tài khoản | SSO, social login |
| **Catalog** | Hai luồng sản phẩm, duyệt, kho, pause | Chuyển đổi kho tự động |
| **Fixed-price** | Checkout COD/VNPAY demo, order, GHN | Đối soát tiền thật |
| **Auction** | Một Event một Lot, manual bid, reserve, buy now | Proxy bid, multi-lot |
| **After-sales** | Buyer cancellation, Staff return/refund, 7-day hold | Tự xử tranh chấp bằng AI |
| **Finance** | Ví/cọc hoàn về available, ghi nhận payment/refund demo | Hệ thống ví điện tử được cấp phép |
| **Reporting** | Dashboard Seller và lịch sử, thông báo | BI dự báo nâng cao |

# **23\. Quy trình liên vai trò — End-to-End**

## **23.1 Fixed-price — từ niêm yết đến giải ngân**

Bước 01 → Seller tạo hàng trong kho bán trực tiếp; nhập ảnh, danh mục, tên, số lượng, mô tả và condition nếu cần.

Bước 02 → Staff kiểm duyệt, duyệt hoặc trả hồ sơ; Buyer chỉ đặt được sản phẩm đủ điều kiện.

Bước 03 → Buyer đặt hàng; hệ thống xác nhận còn hàng và giữ số lượng theo nguyên tắc chống overselling.

Bước 04 → Buyer chọn VNPAY sandbox (thanh toán trước) hoặc COD (trả khi nhận).

Bước 05 → Seller xác nhận đơn hoặc từ chối có lý do; nếu từ chối đơn trả trước thì xử lý hoàn tiền demo.

Bước 06 → Seller chuẩn bị hàng, tạo vận đơn và bàn giao thực tế cho GHN trong khung thời gian.

Bước 07 → GHN cập nhật tracking, giao thành công; Nexus bắt đầu 7 ngày tiếp nhận hậu mãi.

Bước 08 → Nếu không có khiếu nại đang xử lý sau 7 ngày: đơn đủ điều kiện hoàn tất và giải ngân Seller.

## **23.2 Auction — từ ký gửi đến kết thúc Lot**

Bước 01 → Seller tạo hồ sơ hàng ký gửi đấu giá, bắt buộc mô tả và tình trạng.

Bước 02 → Staff duyệt, thẩm định, định giá và lên lịch; Reserve Price bắt buộc.

Bước 03 → Lot mở đấu; Buyer cọc 10% Starting Price trước khi bid hoặc Buy Now.

Bước 04 → Buyer đặt Manual Bid; backend kiểm tra minimum increment và làm tròn mệnh giá.

Bước 05 → Bid hợp lệ trong 10 phút cuối kéo dài deadline thêm 3 phút; Buy Now hợp lệ đóng Lot ngay.

Bước 06 → Khi kết thúc: nếu không đạt Reserve, Lot Unsold và hoàn toàn bộ cọc.

Bước 07 → Nếu có Winner: hoàn cọc cho Buyer thua, Winner có 24 giờ thanh toán phần còn lại.

Bước 08 → Đã thanh toán: tạo luồng fulfillment; không thanh toán do lỗi Winner: tịch thu cọc và trừ uy tín.

## **23.3 Buyer Cancellation — trước bàn giao**

Bước 01 → Buyer gửi yêu cầu hủy có lý do khi GHN chưa nhận hàng.

Bước 02 → Hệ thống ghi nhận yêu cầu chờ Seller xem xét.

Bước 03 → Seller chấp thuận hoặc từ chối kèm lý do.

Bước 04 → Chấp thuận: hủy đơn, hoàn đầy đủ tiền prepaid; COD chưa thu không hoàn; không trừ uy tín hai bên.

Bước 05 → Từ chối: đơn tiếp tục xử lý; nếu GHN đã nhận thì không dùng luồng hủy thông thường.

## **23.4 Return & Refund — sau giao hàng**

Bước 01 → GHN xác nhận giao thành công, bắt đầu cửa sổ 7 ngày.

Bước 02 → Buyer gửi lý do hợp lệ và bằng chứng ảnh trước hết hạn.

Bước 03 → Hệ thống ghi nhận yêu cầu và tạm dừng giải ngân.

Bước 04 → Staff đánh giá, chấp thuận hoặc từ chối có lý do.

Bước 05 → Nếu chấp thuận: Buyer trả hàng; xác nhận hàng trả về; thực hiện hoàn tiền demo.

Bước 06 → Nếu từ chối: thông báo Buyer; giải ngân tiếp tục khi đủ điều kiện.

# **24\. Business Rules Master Register — chi tiết**

| ID | Quy tắc | Trạng thái | Domain | Validation / Invariant | Use Case |
| :---- | :---- | :---- | :---- | :---- | :---- |
| **AUTH-01** | Email OTP là điều kiện kích hoạt tài khoản | Đã chốt | Account | OTP xác minh thành công mới active | UC-01 |
| **AUTH-02** | OTP mới làm mã cũ mất hiệu lực; dùng một lần | Đề xuất | Account | Không cho reuse | UC-01 |
| **SELL-01** | Seller phải qua xác minh điều kiện bán | Đã chốt | Seller | Chưa verified không tạo listing | UC-02 |
| **INV-01** | Hai kho bán trực tiếp/ký gửi đấu giá riêng | Đã chốt | Inventory | Không chuyển hàng qua lại | UC-02 |
| **INV-02** | Mọi sản phẩm mới cần duyệt | Đã chốt | Moderation | Pending không cho mua/bid | UC-03 |
| **INV-03** | Mô tả hàng bán trực tiếp bắt buộc | Đã chốt | Inventory | Thiếu mô tả: reject form | UC-02 |
| **INV-04** | Hàng ký gửi bắt buộc mô tả và condition | Đã chốt | Inventory | Thiếu condition: reject form | UC-02 |
| **INV-05** | Serial nếu có thì quantity \= 1 | Đã chốt | Inventory | Không nhập quantity \>1 cho một serial | UC-02 |
| **INV-06** | Available Stock không được âm | Đã chốt | Inventory | Chống bán vượt tồn | UC-04 |
| **INV-07** | Seller được pause bán khi hàng thực tế không còn | Đã chốt | Inventory | Buyer không checkout khi pause | UC-13 |
| **MOD-01** | Staff duyệt hoặc trả hồ sơ kèm lý do | Đã chốt | Moderation | Log quyết định | UC-03 |
| **FIX-01** | Bán trực tiếp hỗ trợ COD và VNPAY sandbox | Đã chốt | Checkout | Phân biệt tiền đã thu | UC-04/05 |
| **FIX-02** | Seller xác nhận/từ chối đơn | Đã chốt | Order | Không chuyển giao khi từ chối | UC-04/05 |
| **FIX-03** | Tự xác nhận đơn sau 30 phút | Chưa chốt | Order | Không coi là quy tắc chính thức | UC-04/05 |
| **CAN-01** | Buyer yêu cầu hủy trước khi GHN nhận hàng | Đã chốt | Cancellation | Sau handoff thì reject | UC-06 |
| **CAN-02** | Seller phê duyệt hủy hợp lệ: hai bên không mất điểm | Đã chốt | Cancellation | Điểm uy tín giữ nguyên | UC-06 |
| **CAN-03** | Hủy prepaid hoàn đủ; COD chưa thu không hoàn | Đã chốt | Cancellation | Không hoàn trùng | UC-06 |
| **SHIP-01** | Handoff chỉ tính khi GHN nhận thực tế | Đã chốt | Shipping | Waybill created \!= handed over | UC-11 |
| **SHIP-02** | Cảnh báo 48 giờ, tối đa 72 giờ bàn giao | Đã chốt | Shipping | Quá hạn xử lý hủy/hoàn | UC-11 |
| **RET-01** | Yêu cầu hậu mãi trong 7 ngày sau delivered | Đã chốt | Returns | Tính từ timestamp GHN | UC-07 |
| **RET-02** | Chỉ trả vì lỗi hàng/sai mô tả/thiếu hàng | Đã chốt | Returns | Không nhận đổi ý | UC-07 |
| **RET-03** | Staff duyệt thủ công; cần ảnh và lý do | Đã chốt | Returns | Lưu chứng cứ | UC-07 |
| **RET-04** | Yêu cầu pending chặn settlement | Đã chốt | Returns | Không giải ngân khi dispute mở | UC-12 |
| **PAY-01** | Giữ tiền 7 ngày sau delivered | Đã chốt | Settlement | Settlement theo payment status | UC-12 |
| **PAY-02** | Order status khác Payment status | Đề xuất | Data | Không đánh đồng canceled/refunded | UC-12 |
| **AUC-01** | Một Event một Lot trong MVP | Đã chốt | Auction | Thiết kế có thể mở rộng | UC-08 |
| **AUC-02** | Chỉ Manual Bid | Đã chốt | Auction | Không tự bid | UC-09 |
| **AUC-03** | Reserve bắt buộc; Buy Now tùy chọn | Đã chốt | Auction | No reserve \-\> không publish | UC-08 |
| **AUC-04** | Cọc \= 10% Starting Price | Đã chốt | Auction | Cọc trước Bid/Buy Now | UC-09 |
| **AUC-05** | Minimum increment \= 5% Starting Price | Đã chốt | Auction | Kiểm tra server | UC-09 |
| **AUC-06** | Increment làm tròn 1.000/10.000 VND | Đã chốt | Auction | 5% \<10k: 1k, ngược lại 10k | UC-09 |
| **AUC-07** | Bid trong 10 phút cuối \+3 phút deadline | Đã chốt | Auction | Không giới hạn số lần đã chốt | UC-09 |
| **AUC-08** | Buy Now hợp lệ chốt Lot ngay | Đã chốt | Auction | Cần xác nhận explicit | UC-10 |
| **AUC-09** | Không đạt reserve \-\> UNSOLD | Đã chốt | Auction | Hoàn cọc tất cả | UC-10 |
| **AUC-10** | Winner có 24 giờ thanh toán | Đã chốt | Auction | Trừ cọc vào tổng tiền | UC-10 |
| **AUC-11** | Loser hoàn cọc vào Available Balance | Đã chốt | Wallet | Refund idempotent | UC-10 |
| **AUC-12** | Winner default do lỗi cá nhân mất cọc, \-20 | Đã chốt | Auction | 70% Seller, 30% Nexus | UC-10 |
| **REP-01** | Buyer/Seller reputation riêng khởi đầu 100 | Đã chốt | Reputation | Không dùng chung điểm | UC-12 |
| **REP-02** | Thành công \+2, hủy sai \-10, nặng \-30 | Đã chốt | Reputation | Log lý do | UC-12 |
| **REP-03** | Seller không bàn giao nghiêm trọng \-20 | Đã chốt | Reputation | Cần xác định lỗi | UC-11 |

# **25\. Detailed Data Dictionary**

| Entity | Trường nghiệp vụ tối thiểu | Ràng buộc / Ghi chú |
| :---- | :---- | :---- |
| **Account** | account\_id, email, email\_verified, account\_status | Không đồng nhất xác minh email với xác minh Seller |
| **SellerVerification** | seller\_id, verification\_status, verified\_at | Trạng thái eKYC phụ thuộc giải pháp tích hợp |
| **Item** | item\_id, seller\_id, item\_type, name, description, condition | item\_type xác định kho cố định hoặc ký gửi |
| **ItemImage** | image\_id, item\_id, sort\_order | Có ảnh đại diện và ảnh bổ sung |
| **Inventory** | item\_id, total, available, reserved, sold | available \>= 0; reserved \>= 0 |
| **ModerationRequest** | request\_id, item\_id, decision, reason, reviewer\_id | Không được xóa lý do trả hồ sơ |
| **FixedListing** | listing\_id, item\_id, unit\_price, listing\_status | Pause không đồng nghĩa stock \= 0 |
| **AuctionEvent** | event\_id, schedule, status | MVP: đúng một Lot |
| **AuctionLot** | lot\_id, event\_id, starting\_price, reserve\_price, buy\_now\_price | reserve\_price bắt buộc; buy\_now\_price optional |
| **Bid** | bid\_id, lot\_id, bidder\_id, amount, placed\_at | Bất biến amount hợp lệ tại thời điểm đặt |
| **AuctionDeposit** | deposit\_id, lot\_id, buyer\_id, amount, status | Cọc một Buyer một Lot, chống hoàn trùng |
| **Order** | order\_id, buyer\_id, seller\_id, source\_type, order\_status | source\_type fixed-price hoặc auction |
| **OrderLine** | order\_line\_id, order\_id, item\_id, qty, price | Đảm bảo số lượng không vượt stock |
| **Payment** | payment\_id, order\_id, method, amount, payment\_status | COD vs VNPAY sandbox |
| **WalletLedger** | entry\_id, buyer\_id, ref\_type, amount, entry\_type | Bút toán bất biến, idempotency key |
| **Shipment** | shipment\_id, order\_id, ghn\_code, status, handed\_over\_at, delivered\_at | Waybill created không đồng nghĩa handed over |
| **CancellationRequest** | request\_id, order\_id, reason, status, seller\_decision | Chỉ trước GHN nhận |
| **ReturnRequest** | request\_id, order\_id, reason, evidence, status | Tính cửa sổ 7 ngày từ delivered\_at |
| **Settlement** | settlement\_id, order\_id, amount, settlement\_status | Không settled khi return pending |
| **ReputationEvent** | event\_id, account\_id, role\_type, delta, reason | Buyer/Seller score tách biệt |
| **AuditLog** | log\_id, actor\_id, entity\_type, entity\_id, action, created\_at | Lưu ai làm gì, lúc nào |

# **26\. State Transition Specifications**

| Đối tượng | Từ | Đến | Trigger | Guard |
| :---- | :---- | :---- | :---- | :---- |
| **Product moderation** | DRAFT | PENDING | Seller gửi hồ sơ | Đủ trường bắt buộc |
| **Product moderation** | PENDING | APPROVED | Staff duyệt | Đủ tiêu chí kiểm duyệt |
| **Product moderation** | PENDING | RETURNED | Staff trả hồ sơ | Có lý do |
| **Fixed listing** | ACTIVE | PAUSED | Seller tạm dừng | Buyer không được checkout |
| **Fixed listing** | PAUSED | ACTIVE | Seller mở bán | Đủ điều kiện và available \>0 |
| **Order** | CREATED | AWAITING\_SELLER | Checkout hợp lệ | Phương thức payment được xác định |
| **Order** | AWAITING\_SELLER | PREPARING | Seller xác nhận | Không có hủy được duyệt |
| **Order** | PREPARING | HANDED\_OVER | GHN nhận hàng | Có timestamp thực tế |
| **Order** | HANDED\_OVER | DELIVERED | GHN xác nhận giao | Có delivered\_at |
| **Order** | DELIVERED | COMPLETED | Hết 7 ngày | Không return pending |
| **Order** | AWAITING\_SELLER/PREPARING | CANCELLED | Hủy được duyệt | Chưa GHN handoff |
| **Return** | REQUESTED | UNDER\_REVIEW | Staff nhận xử lý | Trong 7 ngày, có bằng chứng |
| **Return** | UNDER\_REVIEW | APPROVED/REJECTED | Staff quyết định | Có lý do |
| **Return** | APPROVED | RETURNED\_REFUNDED | Đã nhận hàng trả và hoàn tiền | Không hoàn trùng |
| **Auction Lot** | SCHEDULED | LIVE | Đến giờ mở | Đã duyệt |
| **Auction Lot** | LIVE | UNSOLD | Hết giờ và dưới reserve | Hoàn toàn bộ cọc |
| **Auction Lot** | LIVE | AWAITING\_WINNER\_PAYMENT | Đạt reserve, đóng lot | Có Winner |
| **Auction Lot** | LIVE | CLOSED\_BY\_BUY\_NOW | Buy Now confirmed | First successful transaction wins |
| **Payment** | UNPAID | PAID | VNPAY callback hợp lệ/COD thu | Không ghi nhận hai lần |
| **Settlement** | HELD | SETTLED | Đủ điều kiện 7 ngày | Không return pending |

Lưu ý: Tên trạng thái ở bảng là bộ từ vựng chuẩn hóa đề xuất cho BA; Developer cần đối chiếu enum thực tế trước khi code. Business invariant có hiệu lực ngay cả khi tên trạng thái trong DB khác.

# **27\. Exception & Race Condition Matrix**

| Mã | Tình huống | Hành vi mong đợi | Mức |
| :---- | :---- | :---- | :---- |
| **EX-01** | Hai Buyer mua đơn vị hàng cuối cùng | Chỉ một giao dịch reserve thành công, giao dịch còn lại báo hết hàng | Bắt buộc |
| **EX-02** | VNPAY callback/IPN đến hai lần | Payment chỉ ghi PAID một lần; không tạo order trùng | Bắt buộc |
| **EX-03** | Buyer hủy đúng lúc GHN nhận hàng | Đảm bảo thứ tự sự kiện; không chấp thuận hủy sau handoff | Đề xuất khóa xử lý |
| **EX-04** | Buyer gửi Return ngày 7, Staff duyệt ngày 10 | Giữ tiền đến khi case kết thúc | Bắt buộc |
| **EX-05** | Hai Buyer Buy Now đồng thời | Chỉ một giao dịch thành công; loser không được tạo đơn thắng | Bắt buộc |
| **EX-06** | Bid đúng sát deadline | So thời điểm backend ghi nhận, không dựa vào đồng hồ client | Đề xuất kỹ thuật |
| **EX-07** | Refund được gọi lại | Không cộng Available Balance hai lần | Bắt buộc |
| **EX-08** | Winner thanh toán lúc timer 24h hết | Thực hiện một quyết định trạng thái nguyên tử | Bắt buộc |
| **EX-09** | GHN trả trạng thái không theo thứ tự | Không hồi quy DELIVERED về trạng thái trước | Đề xuất kỹ thuật |
| **EX-10** | Seller pause hàng khi Buyer checkout | Giữ hàng đã được reserve hợp lệ; không nhận đơn mới sau pause | Đề xuất |
| **EX-11** | Lỗi nhà cung cấp thanh toán | Không tự phạt Winner nếu không phải lỗi Buyer | Bắt buộc |
| **EX-12** | Lot không đạt Reserve dù có bid | Unsold và hoàn cọc tất cả | Bắt buộc |

# **28\. Use Case mở rộng — các luồng chưa đặc tả đầy đủ**

## **UC-10 — Seller tạm ngừng và mở bán trở lại**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Primary Actor** | Seller |
| **Preconditions** | Listing đã được duyệt; Seller sở hữu Listing |
| **Postconditions** | Listing không nhận đơn mới khi Paused. |

### **Main Success Scenario**

1\. Mở kho bán trực tiếp và chọn listing.

2\. Chọn Tạm ngừng bán và ghi nhận lý do.

3\. Hệ thống chuyển Listing sang Paused và chặn checkout mới.

4\. Khi đủ hàng, Seller chọn Tiếp tục bán.

5\. Hệ thống kiểm tra điều kiện trước khi chuyển Active.

### **Alternative & Exception Flows**

* Đang có order đã reserve: không hủy đơn hiện hữu tự động.  
* Stock available \= 0: không cho đặt mới.  
* \[MỞ\] Có cần duyệt lại khi cập nhật thông tin/quantity hay không.

### **Acceptance Criteria (Given–When–Then)**

* Given listing paused, When Buyer checkout, Then bị chặn.  
* Given listing resumed đủ điều kiện, When Buyer mở, Then có thể mua.

## **UC-11 — GHN handoff và quá hạn**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Primary Actor** | Seller, Nexus, GHN |
| **Preconditions** | Đơn đã được Seller xác nhận |
| **Postconditions** | Đơn handed over hoặc hủy đúng chính sách. |

### **Main Success Scenario**

1\. Seller chuẩn bị và tạo vận đơn.

2\. GHN xác nhận đã nhận hàng thực tế.

3\. Hệ thống ghi handed\_over\_at.

4\. GHN cập nhật trạng thái giao.

### **Alternative & Exception Flows**

* Quá 48h chưa handoff: cảnh báo.  
* Quá 72h: hủy/hoàn tiền và xử lý uy tín Seller.  
* Hàng ký gửi vật lý tại Nexus: Nexus chịu trách nhiệm handoff.

### **Acceptance Criteria (Given–When–Then)**

* Given chỉ có mã vận đơn, Then không được coi đã handoff.  
* Given quá 72h không handoff do Seller, Then xử lý vi phạm.

## **UC-12 — Giải ngân sau thời gian giữ tiền**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Primary Actor** | Nexus, Staff |
| **Preconditions** | GHN xác nhận giao thành công |
| **Postconditions** | Settlement đúng số tiền và đúng điều kiện. |

### **Main Success Scenario**

1\. Bắt đầu đếm 7 ngày.

2\. Kiểm tra Return Request còn mở.

3\. Nếu không có tranh chấp và hết hạn, xác nhận đơn đủ điều kiện Completed.

4\. Chuyển Payment/Settlement sang trạng thái settled theo mô phỏng.

5\. Cập nhật lịch sử và thông báo.

### **Alternative & Exception Flows**

* Return pending: tiếp tục giữ tiền.  
* Return approved: xử lý trả hàng/hoàn tiền, không settled.  
* Trùng event: không giải ngân lần hai.

### **Acceptance Criteria (Given–When–Then)**

* Given return pending, Then không settled.  
* Given 7 ngày hết và không dispute, Then được settled.

## **UC-13 — Staff thẩm định và lên lịch đấu giá**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Primary Actor** | Staff, Seller |
| **Preconditions** | Hồ sơ hàng ký gửi được gửi |
| **Postconditions** | Lot Scheduled đủ điều kiện. |

### **Main Success Scenario**

1\. Staff xem thông tin và tình trạng.

2\. Thẩm định và đưa ra Starting Price, Reserve Price, increment, Buy Now nếu phù hợp.

3\. Thiết lập lịch mở/kết thúc phù hợp thời gian kiểm duyệt.

4\. Kiểm tra dữ liệu hợp lệ, công bố Lot.

### **Alternative & Exception Flows**

* Không có Reserve: không công bố.  
* Seller phản hồi giá đề xuất: \[MỞ\] cần chốt quyền xác nhận.  
* Hồ sơ không đạt: trả về có lý do.

### **Acceptance Criteria (Given–When–Then)**

* Given Reserve null, Then publish bị chặn.  
* Given đã công bố, Then Buyer thấy thời gian mở.

## **UC-14 — Buyer sử dụng Buy Now**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Primary Actor** | Buyer |
| **Preconditions** | Lot đang LIVE và có Buy Now |
| **Postconditions** | Lot đóng hợp lệ tại Buy Now Price. |

### **Main Success Scenario**

1\. Buyer có cọc hợp lệ cho Lot.

2\. Chọn Buy Now và xem đúng Buy Now Price.

3\. Xác nhận mua rõ ràng.

4\. Backend kiểm tra Lot còn LIVE và xử lý transaction nguyên tử.

5\. Nếu thành công: đóng Lot ngay, xác lập Winner, hoàn cọc người thua.

### **Alternative & Exception Flows**

* Hai xác nhận đồng thời: chỉ một thắng.  
* Lot đã đóng: không mua được.  
* Buyer chưa cọc: yêu cầu cọc trước.

### **Acceptance Criteria (Given–When–Then)**

* Given bid chạm Buy Now, Then không tự đóng nếu chưa xác nhận Buy Now.  
* Given concurrent buy now, Then chỉ một winner.

## **UC-15 — Staff xử lý yêu cầu trả hàng**

| Thuộc tính | Đặc tả |
| :---- | :---- |
| **Primary Actor** | Staff/CSKH |
| **Preconditions** | Có Return Request trong thời hạn |
| **Postconditions** | Case approved/refunded hoặc rejected có lịch sử. |

### **Main Success Scenario**

1\. Xem đơn, delivered\_at, lý do, ảnh bằng chứng.

2\. Xác định có thuộc lý do được chấp nhận không.

3\. Duyệt hoặc từ chối kèm lý do.

4\. Nếu duyệt, hướng dẫn trả hàng và chờ xác nhận hàng về.

5\. Hoàn tiền demo khi điều kiện trả hàng hoàn tất.

### **Alternative & Exception Flows**

* Buyer đổi ý: từ chối.  
* Yêu cầu gửi ngày 6, duyệt ngày 10: vẫn hợp lệ.  
* Phí hoàn hàng chưa chốt: Staff xử lý theo chính sách sau khi xác nhận.

### **Acceptance Criteria (Given–When–Then)**

* Given return pending, Then giữ tiền.  
* Given hàng chưa được xác nhận trả về, Then chưa refund.

# **29\. Acceptance Criteria — bộ kiểm thử theo miền nghiệp vụ**

| AC ID | Domain | Given/When | Then |
| :---- | :---- | :---- | :---- |
| **AC-01** | Account | OTP hợp lệ | Account verified và OTP không tái sử dụng |
| **AC-02** | Seller | Chưa xác minh quyền bán | Không được đăng hàng |
| **AC-03** | Inventory | Thiếu mô tả fixed-price | Không submit moderation |
| **AC-04** | Inventory | Thiếu condition ký gửi | Không submit moderation |
| **AC-05** | Inventory | Hai Buyer checkout stock cuối | Không oversell |
| **AC-06** | Moderation | Staff trả hồ sơ | Có reason và thông báo |
| **AC-07** | Fixed-price | VNPAY thất bại | Không ghi PAID |
| **AC-08** | Fixed-price | COD đặt hàng | Payment unpaid trước giao |
| **AC-09** | Cancellation | Buyer yêu cầu trước handoff, Seller duyệt | Cancel, refund prepaid, reputation không đổi |
| **AC-10** | Cancellation | Buyer yêu cầu sau handoff | Từ chối luồng cancel |
| **AC-11** | Shipping | Có waybill chưa handoff | Không ghi HANDED\_OVER |
| **AC-12** | Shipping | Seller không bàn giao quá 72h | Hủy/hoàn tiền và xử lý lỗi Seller |
| **AC-13** | Return | Đổi ý sau giao | Không đủ điều kiện return |
| **AC-14** | Return | Gửi trong ngày thứ 7 | Tiếp nhận và hold tiền |
| **AC-15** | Return | Staff duyệt, hàng chưa trả | Chưa hoàn tiền |
| **AC-16** | Auction | Reserve không có | Không publish |
| **AC-17** | Auction | Bid dưới minimum | Reject không cập nhật giá |
| **AC-18** | Auction | Bid trong 10 phút cuối | Deadline \+3 phút |
| **AC-19** | Auction | Lot dưới reserve | Unsold và refund cọc |
| **AC-20** | Auction | Buy Now được xác nhận | Đóng Lot đúng giá Buy Now |
| **AC-21** | Auction | Winner không thanh toán do lỗi cá nhân | Forfeit, \-20, 70/30 |
| **AC-22** | Wallet | Refund event trùng | Available chỉ tăng một lần |
| **AC-23** | Settlement | Delivered 7 ngày, không dispute | Cho settled |
| **AC-24** | Settlement | Dispute đang xử lý | Chặn settled |
| **AC-25** | Reputation | Hủy theo Buyer được duyệt | Không trừ Buyer/Seller |

# **30\. Authorization Matrix — đề xuất kiểm soát quyền**

| Hành động | Buyer | Seller | Staff/CSKH | Admin |
| :---- | :---- | :---- | :---- | :---- |
| **Đăng ký/OTP** | Có | Có | Không | Không |
| **Tạo sản phẩm** | Không | Có | Không | Không |
| **Duyệt sản phẩm** | Không | Không | Theo quyền | Theo quyền |
| **Tạo Lot/định giá** | Không | Đề xuất | Theo quyền | Theo quyền |
| **Manual Bid** | Có | Nếu đủ điều kiện Buyer | Không mặc định | Không mặc định |
| **Xác nhận đơn** | Không | Đơn của mình | Không mặc định | Theo quyền |
| **Yêu cầu hủy** | Đơn của mình | Không | Hỗ trợ | Theo quyền |
| **Duyệt hủy Buyer** | Không | Đơn của mình | Hỗ trợ | Theo quyền |
| **Yêu cầu Return** | Đơn của mình | Không | Không | Không |
| **Duyệt Return** | Không | Không | Theo quyền | Theo quyền |
| **Quản lý danh mục** | Không | Không | Theo quyền | Theo quyền |
| **Quản lý role** | Không | Không | Không | Theo quyền |

Ma trận này là baseline phân tích, chưa khẳng định mapping quyền đã có trong ứng dụng. Các thao tác của Staff/Admin phải có audit log.

# **31\. Non-functional Requirements & Control Checklist**

| Mã | Yêu cầu | Cách kiểm chứng đề xuất |
| :---- | :---- | :---- |
| **NFR-01** | Bảo toàn tính nhất quán stock và payment khi concurrent requests | Test hai checkout stock cuối |
| **NFR-02** | Idempotency cho callback thanh toán, refund và settlement | Replay callback/event |
| **NFR-03** | Thời gian backend là nguồn xác định bid/deadline | Test client clock sai |
| **NFR-04** | Audit log cho moderation, refund, score, settlement | Kiểm tra actor, timestamp, old/new status |
| **NFR-05** | Không lộ OTP, token và thông tin nhạy cảm trong log | Kiểm tra logging |
| **NFR-06** | Mọi thay đổi trạng thái phải kiểm tra quyền sở hữu và vai trò | Test unauthorized access |
| **NFR-07** | Giao diện tiếng Việt và thông báo lỗi có thể hiểu | UX review |
| **NFR-08** | Lỗi dịch vụ GHN/VNPAY không được tạo trạng thái thành công giả | Failure injection demo |

# **32\. Traceability — BR → UC → AC**

| Business Rule | Use Case | Acceptance Criteria |
| :---- | :---- | :---- |
| **AUTH-01** | UC-01 | AC-01 |
| **SELL-01** | UC-02 | AC-02 |
| **INV-03/04** | UC-02 | AC-03/04 |
| **INV-06** | UC-04/05 | AC-05 |
| **MOD-01** | UC-03 | AC-06 |
| **FIX-01** | UC-04/05 | AC-07/08 |
| **CAN-01/02/03** | UC-06 | AC-09/10 |
| **SHIP-01/02** | UC-11 | AC-11/12 |
| **RET-01/02/03** | UC-07/15 | AC-13/14/15 |
| **AUC-03** | UC-08/13 | AC-16 |
| **AUC-05/06/07** | UC-09 | AC-17/18 |
| **AUC-09/10/11/12** | UC-10/14 | AC-19/20/21/22 |
| **PAY-01/RET-04** | UC-12 | AC-23/24 |
| **REP-01/02** | UC-06/12 | AC-25 |

# **33\. Open Questions & Decision Log**

| ID | Câu hỏi | Ảnh hưởng | Khuyến nghị |
| :---- | :---- | :---- | :---- |
| **OQ-01** | Có tự xác nhận Seller sau 30 phút không? | Order SLA, state transition | Chưa bật tự động cho đến khi chốt |
| **OQ-02** | Mô tả sản phẩm tối thiểu/tối đa bao nhiêu ký tự? | Form validation | Chốt theo loại hàng |
| **OQ-03** | Sửa giá/quantity sản phẩm đang bán cần duyệt lại? | Moderation, inventory | Phân biệt sửa nội dung và stock |
| **OQ-04** | Ai chịu phí trả hàng và deadline gửi trả? | Return/Refund | Staff quyết định thủ công MVP |
| **OQ-05** | Seller có quyền từ chối phương án giá Staff thẩm định? | Auction publish | Cần xác nhận trách nhiệm |
| **OQ-06** | Winner default: đóng Lot hay mời bidder thứ 2? | Auction lifecycle | Đóng Lot trong MVP nếu chưa chốt |
| **OQ-07** | Điểm uy tín bao nhiêu thì hạn chế quyền? | Account restrictions | Không khóa tự động khi chưa chốt |
| **OQ-08** | Ký gửi vật lý tính phí dịch vụ thế nào? | Seller payout | Cần mô hình phí minh bạch |
| **OQ-09** | Phân quyền cụ thể Staff và Admin? | Authorization | Duyệt theo action-level |
| **OQ-10** | Giới hạn số lần anti-sniping? | Auction timing | Hiện chưa có cap |
| **OQ-11** | Đơn có nhiều Seller xử lý tách order như thế nào? | Checkout/shipping | MVP có thể tách order theo Seller |
| **OQ-12** | GHN không nhận COD/đối soát demo xử lý ra sao? | Payment | Không giả lập là tiền thật |

# **34\. Business Glossary**

| Thuật ngữ | Định nghĩa |
| :---- | :---- |
| **Business Rule** | Quy tắc điều chỉnh hành vi nghiệp vụ |
| **Event** | Phiên/khung đấu giá; MVP gắn một Lot |
| **Lot** | Đơn vị sản phẩm/hàng đấu giá |
| **Reserve Price** | Giá tối thiểu cần đạt để Lot bán thành công |
| **Starting Price** | Giá khởi điểm để tính cọc và bước giá |
| **Buy Now** | Giá mua ngay tùy chọn, cần xác nhận riêng |
| **Manual Bid** | Buyer chủ động nhập giá, không tự động đặt giá |
| **Anti-sniping** | Gia hạn deadline khi có bid hợp lệ phút cuối |
| **Available Stock** | Số lượng có thể bán |
| **Reserved Stock** | Số lượng đã giữ cho checkout/đơn |
| **GHN Handoff** | Thời điểm GHN xác nhận đã nhận hàng thực tế |
| **Return & Refund** | Yêu cầu trả hàng/hoàn tiền do lỗi hợp lệ |
| **Settlement** | Ghi nhận giải ngân tiền cho Seller |
| **Reputation** | Điểm uy tín tách Buyer và Seller |

# **35\. BA Handover & Review Checklist**

* Mỗi rule có ID và nhãn Đã chốt/Đề xuất/Chưa chốt.  
* Mỗi Use Case có actor, precondition, main flow, exception, postcondition, AC.  
* Mỗi trạng thái có trigger, guard, quyền thực hiện và ảnh hưởng payment/stock.  
* Không trộn trạng thái Order, Payment, Shipping, Return và Settlement.  
* Các tình huống cạnh tranh (concurrency) và retry được kiểm thử.  
* Mọi quyết định thay đổi quy tắc cập nhật đồng thời BRC, UC, AC và UI.  
* Không tuyên bố tính năng đã code xong nếu chưa kiểm tra trực tiếp ứng dụng.
