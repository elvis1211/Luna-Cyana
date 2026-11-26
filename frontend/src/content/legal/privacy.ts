// Chính sách bảo mật Luna Cyana (bản 26/11/2026, dựa trên đặc tả v0.8). Viết dạng Markdown, hiển thị bằng LegalDocument.
// Các mục trong [ ] là thông tin đơn vị vận hành cần điền trước khi công bố chính thức.
export const PRIVACY_UPDATED = '26/11/2026'

export const PRIVACY_MD = `
## 1. Giới thiệu và phạm vi

Chính sách này giải thích cách **Luna Cyana** (**\\[Tên pháp nhân đơn vị vận hành\\], \\[Địa chỉ\\], \\[Email liên hệ về dữ liệu\\]**) thu thập, sử dụng, chia sẻ và bảo vệ dữ liệu cá nhân của Buyer, Seller và người truy cập sàn thương mại điện tử Luna Cyana. Chính sách đi kèm Điều khoản sử dụng.

### 1.1 Căn cứ pháp lý

Chính sách được xây dựng theo các quy định của pháp luật Việt Nam về bảo vệ dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP), thương mại điện tử và bảo vệ quyền lợi người tiêu dùng. Các văn bản này có thể được sửa đổi, nên đơn vị vận hành cần rà soát với tư vấn pháp lý trước khi công bố chính thức.

### 1.2 Giai đoạn thử nghiệm

Trong giai đoạn thử nghiệm, thanh toán chạy trên VNPAY Sandbox và vận chuyển ở chế độ GHN demo. Vui lòng không nhập thông tin thẻ hoặc tài khoản ngân hàng thật vào môi trường thử nghiệm; hãy dùng thông tin thử do nhà cung cấp công bố.

## 2. Dữ liệu thu thập, mục đích và cơ sở xử lý

| Nhóm dữ liệu | Ví dụ | Mục đích | Cơ sở xử lý |
| --- | --- | --- | --- |
| Tài khoản | Email, mật khẩu (lưu dạng mã hóa), mã OTP, họ tên | Đăng ký, xác minh, đăng nhập, khôi phục tài khoản | Thực hiện hợp đồng sử dụng dịch vụ |
| Giao nhận | Tên người nhận, số điện thoại, địa chỉ | Tạo vận đơn, giao hàng, trả hàng | Thực hiện hợp đồng mua bán |
| Giao dịch | Đơn hàng, bid, Auto-bid, cọc, thanh toán, hoàn tiền, payout | Vận hành đấu giá, đối soát, chống gian lận | Hợp đồng; nghĩa vụ kế toán theo luật |
| Seller | Sản phẩm, ảnh, mô tả, thông tin tài khoản nhận tiền | Đăng bán, ký gửi, chi trả | Hợp đồng |
| Hỗ trợ | Khiếu nại, đổi trả, bằng chứng ảnh và video | Giải quyết tranh chấp | Hợp đồng; lợi ích hợp pháp |
| Điểm uy tín | Sổ cái tăng giảm điểm, lý do | Kiểm soát hành vi, khiếu nại điểm | Lợi ích hợp pháp |
| Kỹ thuật | Địa chỉ IP, thiết bị, nhật ký truy cập và thao tác | Bảo mật, phát hiện lạm dụng, ghi vết thao tác | Lợi ích hợp pháp |

Luna Cyana **không lưu số thẻ ngân hàng** của Buyer; thanh toán trực tuyến được xử lý trên cổng VNPAY. Nền tảng không yêu cầu dữ liệu nhạy cảm. Nếu bạn cung cấp hình ảnh có người hoặc giấy tờ, bạn phải bảo đảm có quyền cung cấp.

### 2.1 Không dùng cho mục đích khác

Dữ liệu chỉ được dùng cho mục đích đã nêu. Khi cần dùng cho mục đích mới (ví dụ tiếp thị), Luna Cyana sẽ xin sự đồng ý riêng của bạn.

## 3. Chia sẻ dữ liệu

Luna Cyana **không bán** dữ liệu cá nhân. Dữ liệu chỉ được chia sẻ trong các trường hợp sau, với phạm vi tối thiểu cần thiết:

| Bên nhận | Dữ liệu | Lý do |
| --- | --- | --- |
| Seller | Tên, số điện thoại, địa chỉ giao của Buyer chỉ ở đơn của Seller đó | Đóng gói và giao hàng |
| Buyer | Tên hiển thị của Seller, sản phẩm, đánh giá | Mua bán |
| Người dùng khác trong phiên đấu giá | Bid được hiển thị bằng tên ẩn danh; mức trần Auto-bid không hiển thị với ai | Công khai phiên, chống gian lận |
| VNPAY | Thông tin giao dịch, số tiền, mã đơn | Thanh toán và hoàn tiền |
| GHN | Tên, số điện thoại, địa chỉ hai bên, giá trị đơn, tiền thu hộ | Vận chuyển |
| Staff của Luna Cyana | Chỉ dữ liệu cần cho nhiệm vụ được giao (duyệt, thẩm định, kho, đối soát, hỗ trợ); mọi thao tác được ghi nhật ký | Vận hành |
| Cơ quan nhà nước | Theo yêu cầu hợp pháp bằng văn bản | Tuân thủ pháp luật |

Các đối tác VNPAY và GHN xử lý dữ liệu theo chính sách của họ. Trong giai đoạn thử nghiệm, hai đối tác này chạy ở chế độ sandbox hoặc demo. Luna Cyana không chuyển dữ liệu cá nhân ra nước ngoài, trừ khi hạ tầng máy chủ của nhà cung cấp đặt ở nước ngoài (**\\[Đơn vị vận hành điền nơi đặt máy chủ\\]**), khi đó sẽ thực hiện đánh giá và thông báo theo quy định.

## 4. Lưu trữ và bảo mật

### 4.1 Biện pháp bảo mật

- Mật khẩu được lưu dưới dạng mã hóa một chiều; kết nối dùng mã hóa khi truyền.
- Phân quyền theo vai trò: Staff chia 5 nhóm (duyệt, đấu giá, kho, tài chính, hỗ trợ) và chỉ thấy dữ liệu cần cho nhóm của mình. Khi Staff mất quyền hoặc bị khóa, nhiệm vụ đang giữ bị thu hồi ngay.
- Mọi thao tác của Staff và Admin (duyệt, hủy, hoàn tiền, điều chỉnh điểm hoặc tồn kho) được ghi nhật ký có người làm, thời điểm và giá trị trước sau.
- Bid, thanh toán và Mua ngay được xử lý để tránh trùng lặp khi bấm nhiều lần.

### 4.2 Thời hạn lưu trữ

| Loại dữ liệu | Thời hạn |
| --- | --- |
| Tài khoản | Trong thời gian tài khoản còn hoạt động; xóa hoặc ẩn danh sau khi bạn yêu cầu xóa và hết nghĩa vụ pháp lý |
| Đơn hàng, thanh toán, payout, sổ cái điểm | **\\[Số năm, ví dụ 10 năm, theo yêu cầu kế toán đơn vị vận hành xác nhận\\]** |
| Bằng chứng khiếu nại (ảnh, video) | **\\[Số tháng, ví dụ 12 tháng sau khi đóng vụ việc\\]** |
| Nhật ký kỹ thuật | **\\[Số tháng, ví dụ 6 tháng\\]** |

Dữ liệu giao dịch cần giữ để đối soát và tuân thủ pháp luật sẽ không bị xóa theo yêu cầu của bạn trong thời hạn này, nhưng được giới hạn truy cập.

### 4.3 Sự cố dữ liệu

Khi phát hiện rò rỉ hoặc truy cập trái phép ảnh hưởng đến dữ liệu cá nhân, Luna Cyana sẽ xử lý, thông báo cho người dùng bị ảnh hưởng và báo cơ quan có thẩm quyền theo quy định.

## 5. Quyền của bạn và các quy định khác

### 5.1 Quyền của chủ thể dữ liệu

Bạn có quyền: biết và truy cập dữ liệu của mình; chỉnh sửa thông tin sai; yêu cầu xóa hoặc hạn chế xử lý (trừ dữ liệu phải lưu theo mục 4.2); rút lại sự đồng ý (và phản đối xử lý) khi việc xử lý dựa trên đồng ý; khiếu nại hoặc khiếu kiện. Luna Cyana trả lời yêu cầu trong **\\[72 giờ, theo quy định\\]** sau khi nhận đủ hồ sơ.

Khi xóa tài khoản, các giao dịch đang chạy (phiên đang tham gia, đơn chưa hoàn tất, khoản tiền đang chờ chi) phải được hoàn tất trước.

### 5.2 Cookie và dữ liệu kỹ thuật

Nền tảng dùng cookie để duy trì phiên đăng nhập, ghi nhớ tùy chọn và bảo mật. Cookie phân tích hoặc quảng cáo (nếu có) chỉ bật khi bạn đồng ý; bạn có thể tắt cookie trong trình duyệt nhưng một số chức năng có thể không hoạt động.

### 5.3 Trẻ em

Dịch vụ dành cho người từ 18 tuổi trở lên hoặc có người giám hộ đồng ý. Nếu phát hiện dữ liệu của trẻ em không có sự đồng ý của người giám hộ, Luna Cyana sẽ xóa hoặc hạn chế xử lý dữ liệu đó.

### 5.4 Thay đổi chính sách

Chính sách có thể được cập nhật. Thay đổi quan trọng sẽ được thông báo trên nền tảng hoặc qua email trước khi có hiệu lực.

### 5.5 Liên hệ

Mọi câu hỏi, yêu cầu về dữ liệu cá nhân gửi tới **\\[Email bộ phận bảo vệ dữ liệu\\]**, **\\[Số điện thoại\\]**, **\\[Địa chỉ\\]**.

*Lưu ý: các mục trong ngoặc vuông [ ] là thông tin đơn vị vận hành cần điền. Văn bản dựa trên đặc tả nghiệp vụ v0.8 và chưa phải tư vấn pháp lý; nên nhờ luật sư rà soát trước khi công bố.*
`
