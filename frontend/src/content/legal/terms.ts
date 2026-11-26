// Điều khoản sử dụng Luna Cyana (bản 26/11/2026, dựa trên đặc tả v0.8). Viết dạng Markdown, hiển thị bằng LegalDocument.
// Các mục trong [ ] là thông tin đơn vị vận hành cần điền trước khi công bố chính thức.
export const TERMS_UPDATED = '26/11/2026'

export const TERMS_MD = `
## 1. Giới thiệu và chấp nhận điều khoản

**Luna Cyana** là sàn thương mại điện tử kết nối người bán và người mua, gồm hai hình thức giao dịch: **Mua trên sàn** (mua hàng có giá niêm yết) và **Đấu giá có thời hạn** (hàng do Seller đấu giá hoặc ký gửi qua dịch vụ Online/Premium). Tài liệu này là điều khoản sử dụng giữa bạn và đơn vị vận hành Luna Cyana (**\\[Tên pháp nhân đơn vị vận hành\\], \\[Địa chỉ\\], \\[Mã số doanh nghiệp\\]**, sau đây gọi là "Luna Cyana" hoặc "nền tảng").

Khi tạo tài khoản, đăng nhập hoặc tiếp tục sử dụng dịch vụ, bạn xác nhận đã đọc, hiểu và đồng ý với điều khoản này cùng Chính sách bảo mật của Luna Cyana. Nếu không đồng ý, vui lòng không sử dụng dịch vụ.

### 1.1 Giải thích từ ngữ

| Thuật ngữ | Nghĩa |
| --- | --- |
| Buyer | Người mua, gồm người mua hàng trên sàn và người tham gia đấu giá |
| Seller | Người bán đăng sản phẩm, đăng ký dịch vụ ký gửi hoặc tổ chức đấu giá |
| Staff | Nhân sự của Luna Cyana xử lý duyệt sản phẩm, đấu giá, kho, tài chính và hỗ trợ |
| Starting, Reserve | Giá khởi điểm của phiên; giá sàn tối thiểu để Seller chấp nhận bán |
| Cọc | Khoản tiền Buyer khóa để được tham gia một phiên đấu giá |
| Winner | Người thắng phiên đấu giá |
| Điểm uy tín | Chỉ số đánh giá mức độ tuân thủ của tài khoản, xem mục 2.4 |

### 1.2 Giai đoạn thử nghiệm

Trong giai đoạn thử nghiệm (MVP), thanh toán trực tuyến chạy trên môi trường **VNPAY Sandbox** và vận chuyển chạy ở chế độ **GHN demo**; các giao dịch ghi nhận trong môi trường này có thể không phát sinh dòng tiền hay vận đơn thật. Khi nền tảng chuyển sang vận hành thật, Luna Cyana sẽ thông báo trước và cập nhật điều khoản này.

## 2. Tài khoản và điểm uy tín

### 2.1 Đăng ký và xác minh

- Buyer và Seller tự đăng ký. Đăng ký bắt buộc xác minh email; mã OTP chỉ dùng được một lần.
- Bạn phải cung cấp thông tin chính xác, đầy đủ và cập nhật khi có thay đổi. Người dùng phải đủ 18 tuổi hoặc có người giám hộ đồng ý.
- Mỗi người dùng giữ bí mật mật khẩu và mã OTP, chịu trách nhiệm về hoạt động diễn ra trên tài khoản của mình. Thấy dấu hiệu bị lộ tài khoản, hãy báo ngay cho bộ phận hỗ trợ.

### 2.2 Vai trò

Một tài khoản có thể vừa mua vừa bán. Staff và Admin là tài khoản nội bộ của Luna Cyana; Staff chỉ xem dữ liệu cần thiết cho công việc được giao (xem Chính sách bảo mật).

### 2.3 Người bán đăng sản phẩm

- Mọi sản phẩm mới phải được Staff duyệt trước khi hiển thị. Sản phẩm không đạt sẽ có lý do và Seller được sửa rồi gửi lại.
- Hình ảnh JPEG, PNG hoặc WebP, từ 3 đến 10 ảnh, mỗi ảnh không quá 2MB; mô tả từ 25 đến 2000 ký tự. Nếu khai thương hiệu hoặc số serial thì cần ít nhất một ảnh thấy rõ thông tin đó.
- Seller chịu trách nhiệm về tính trung thực, nguồn gốc hợp pháp và quyền bán hàng. Giá được Seller tự đặt và đổi tự do; đơn đã đặt giữ giá và nội dung tại thời điểm đặt.
- Khi sửa tên, mô tả, ảnh, danh mục hoặc tình trạng, nội dung mới phải được duyệt lại; bản cũ vẫn hiển thị trong lúc chờ.

### 2.4 Điểm uy tín

Mỗi Buyer và Seller bắt đầu với 100 điểm (tối đa 100). Điểm tăng +2 cho mỗi đơn giao thành công và qua 7 ngày không đổi trả (tối đa 10 điểm mỗi ngày) và bị trừ khi vi phạm, ví dụ Winner không thanh toán (-20), Seller hủy đơn muộn (-10 đến -20), từ chối nhận hàng COD (-10).

| Điểm | Hệ quả |
| --- | --- |
| 80 đến 100 | Bình thường |
| 50 đến 79 | Cảnh báo |
| 20 đến 49 | Hạn chế: Buyer không được bid hoặc Mua ngay mới; Seller không đăng sản phẩm hoặc ký gửi mới |
| Dưới 20 | Tự động khóa tài khoản |

Bạn có thể khiếu nại việc trừ điểm trong 7 ngày qua bộ phận hỗ trợ. Lỗi do cổng thanh toán, vận chuyển hoặc hệ thống sẽ được Staff xác minh trước khi trừ điểm.

## 3. Mua trên sàn

### 3.1 Đặt hàng và thanh toán

- Bạn có thể đặt nhiều sản phẩm của nhiều Seller trong một giỏ; hệ thống tách thành một đơn cho mỗi Seller. Thanh toán VNPAY chỉ một lần nhưng hoàn tiền theo từng đơn; COD tính theo từng đơn.
- Thanh toán VNPAY: hàng được giữ 15 phút để bạn thanh toán (có thể thử lại trong thời gian giữ); hết 15 phút hoặc thanh toán lỗi thì đơn bị hủy và hàng trả về kho. COD: hàng được trừ khi đặt đơn; bạn trả tiền khi nhận hàng.
- Giá hiển thị chưa gồm phí vận chuyển. Phí vận chuyển (gồm phí bảo hiểm theo giá trị đơn và phí thu hộ nếu là COD) do Buyer trả.
- Hệ thống chưa hỗ trợ voucher trong giai đoạn này.

### 3.2 Xác nhận và hủy đơn

- Seller có 1 giờ để xác nhận đơn; không phản hồi thì đơn tự xác nhận. Đơn COD tự xác nhận không có nghĩa là đã thanh toán.
- Buyer có thể hủy đơn trước khi GHN lấy hàng. Sau khi GHN lấy hàng, cả Buyer và Seller không được hủy; chỉ còn quyền đổi trả.
- Seller từ chối trong 1 giờ đầu hoặc hủy đến giờ thứ 24 (khi GHN chưa lấy) thì không bị trừ điểm. Hủy từ giờ 24 đến 48 bị trừ 10 điểm (trừ trường hợp bất khả kháng đã được xác minh); sau 48 giờ Seller hết quyền hủy. Seller không tạo vận đơn: cảnh báo ở giờ 48, tự hủy ở giờ 72 và bị trừ 20 điểm.
- Nếu GHN không lấy hàng sau 4 ngày dù Seller đã tạo vận đơn đúng hạn, Luna Cyana xử lý với GHN và Seller không bị phạt.

### 3.3 Đổi trả và hoàn tiền

- Buyer yêu cầu đổi trả trong **7 ngày** kể từ khi nhận hàng, với lý do hợp lệ: sai hàng, sai mô tả, hàng lỗi, thiếu hàng hoặc hư hỏng khi vận chuyển. Bộ phận hỗ trợ phân loại và quyết định.
- Sau khi yêu cầu được chấp nhận, Buyer có 7 ngày để gửi hàng về; quá hạn thì yêu cầu tự đóng. Phí gửi trả do Seller chịu khi lý do hợp lệ. Không có việc hoàn một phần mà vẫn giữ hàng; với đơn nhiều sản phẩm, chỉ hoàn đúng phần hàng trả lại.
- Hàng hư do vận chuyển thuộc trách nhiệm đơn vị vận chuyển. Để được xét, Seller cần ảnh đóng gói trước khi giao, Buyer cần quay video hoặc chụp ảnh khi mở hàng. Trong lúc chờ đơn vị vận chuyển, Seller tạm chịu phần hoàn cho Buyer.
- Buyer từ chối nhận hàng COD không có lý do hợp lệ bị trừ 10 điểm uy tín; phí gửi trả là khoản Buyer phải hoàn lại.

## 4. Đấu giá

### 4.1 Tham gia và cọc

- Mỗi phiên đấu giá là một lô hàng, có giá khởi điểm (tối thiểu 100.000đ), giá sàn (Reserve) và một bước giá cố định trong suốt phiên. Seller không được bid vào lô của chính mình.
- Trước khi bid, Auto-bid hoặc Mua ngay, bạn phải khóa cọc bằng **10% giá khởi điểm, làm tròn lên 10.000đ**. Mức cọc cố định theo phiên và chỉ khóa một lần.
- Người không thắng được hoàn cọc khi phiên kết thúc.

### 4.2 Cách bid

- **Bid thủ công (Manual Bid):** mỗi lần bạn nhập một mức giá không thấp hơn giá hiện tại cộng một bước.
- **Auto-bid:** bạn nhập một mức trần; hệ thống bid thay bạn, mỗi lần chỉ cao hơn đối thủ đúng một bước cho đến khi chạm trần. Mức trần được giữ bí mật với mọi người, chỉ được tăng chứ không được giảm, và không vượt giá Mua ngay. Bạn có thể tắt Auto-bid bất cứ lúc nào, nhưng các bid đã đặt vẫn có hiệu lực và tiền cọc vẫn bị khóa.
- Nếu hai trần bằng nhau, người đặt trước (theo giờ máy chủ) được ưu tiên.
- Bid hợp lệ đã đặt **không thể rút lại**.
- **Chống bid phút chót:** bid hợp lệ trong 10 phút cuối sẽ cộng thêm 3 phút vào giờ kết thúc, không giới hạn số lần.

### 4.3 Mua ngay

Nếu phiên có giá Mua ngay, bạn có thể chốt ở mức giá đó bất kỳ lúc nào trong phiên. Phiên đóng ngay, bạn trở thành Winner và các bidder khác được hoàn cọc. Hai người bấm cùng lúc thì người đến trước thắng.

### 4.4 Kết quả và nghĩa vụ của Winner

- Giá cuối thấp hơn giá sàn: phiên không bán được, hoàn 100% cọc.
- Đạt giá sàn: Winner phải thanh toán phần còn lại (giá chốt trừ cọc) trong **24 giờ**.
- **Winner không thanh toán** do lỗi cá nhân: mất 100% cọc (70% bồi thường Seller, 30% nền tảng), trừ 20 điểm uy tín và giao dịch đóng; Luna Cyana không chuyển lô cho người trả giá thứ hai. Lỗi do cổng thanh toán hoặc hệ thống sẽ được Staff xác minh trước khi tịch thu cọc hoặc trừ điểm.
- Hàng đấu giá cũng có quyền đổi trả 7 ngày, chỉ trả nguyên cả lô.

### 4.5 Hủy phiên

Phiên có thể bị hủy khi có lý do và bằng chứng (Staff Đấu giá quyết với giá sàn dưới 50 triệu; từ 50 triệu phải có Admin duyệt). Nếu đã có bid, mọi người được hoàn 100% cọc và không ai bị phạt.

### 4.6 Hiển thị

Khách chưa đăng nhập xem được chi tiết phiên, giá hiện tại và thời gian còn lại nhưng không thấy danh sách bid; người đã đăng nhập thấy danh sách bid với tên ẩn danh.

## 5. Ký gửi đấu giá (Online và Premium)

Seller có thể nhờ Luna Cyana đưa hàng lên đấu giá qua hai dịch vụ. Chỉ sản phẩm đã được duyệt vào kho ký gửi mới được đăng ký dịch vụ.

- **Online:** Staff Đấu giá định giá dựa trên hồ sơ online; Seller xác nhận báo giá và phí rồi phiên được lên lịch.
- **Premium:** ngoài bước trên, Seller gửi hàng về kho Luna Cyana. Nhân sự kho nhận hàng, chụp ảnh và kiểm tra theo danh mục: khác sản phẩm, thiếu phụ kiện, hư hỏng hoặc trầy không có trong ảnh, nghi hàng giả. Bộ phận Đấu giá xem xét trong 1 ngày làm việc. Ảnh tại kho được hiển thị kèm nhãn "đã kiểm tra tại kho Luna Cyana".

### 5.1 Phí ký gửi

Phí cố định theo giá trị thị trường được thẩm định, đã bao gồm thuế:

| Giá trị thẩm định | Online | Premium |
| --- | --- | --- |
| Dưới 5 triệu | 99.000đ | 299.000đ |
| Từ 5 đến dưới 20 triệu | 199.000đ | 499.000đ |
| Từ 20 triệu | 299.000đ | 999.000đ |

Phí ký gửi **không được hoàn** khi phiên không bán được. Phí được hoàn khi Winner không thanh toán hoặc khi phiên không bán được mà Seller không muốn tái đấu giá (một lần, theo điều kiện dưới đây). Sau các trường hợp này, Seller được tái đấu giá miễn phí phí ký gửi một lần; từ lần thứ hai trở đi tính phí bình thường.

### 5.2 Sai khác khi nhận hàng (Premium)

Nếu hàng thực tế khác đáng kể so với hồ sơ, bộ phận Đấu giá quyết định một trong ba hướng:

- **Điều chỉnh:** hạng thấp hơn thì hoàn phần chênh lệch phí; hạng cao hơn thì không thu thêm. Seller xác nhận đồng ý lại.
- **Rút dịch vụ:** theo mục 5.3.
- **Từ chối hàng:** không hoàn phí, Seller trả phí gửi trả, trừ 30 điểm uy tín.

### 5.3 Rút dịch vụ

Seller rút khi chưa thanh toán phí thì không mất gì. Với Premium đã thanh toán: hàng chưa về kho được hoàn 100% phí; hàng đã về kho nhưng chưa lên lịch giữ lại 20% phí (hoàn 80%), Seller trả phí gửi trả. Sau khi đã lên lịch phiên, Seller không được rút; muốn dừng phải qua quy trình hủy phiên (mục 4.5).

## 6. Phí, thanh toán cho Seller và các quy định chung

### 6.1 Phí và hoa hồng

| Giao dịch | Phí | Người trả |
| --- | --- | --- |
| Mua trên sàn | 6% giá hàng (không gồm vận chuyển) + 3.000đ mỗi đơn | Seller, trừ vào tiền thanh toán |
| Đấu giá | Hoa hồng 6% trên giá chốt (hoặc giá Mua ngay) | Seller |
| Ký gửi | Theo bảng ở mục 5.1 | Seller |

Đơn bị hủy hoặc hoàn toàn bộ thì không tính phí. Trả một phần hàng thì hoàn 6% của phần trả và giữ 3.000đ. Đổi trả thành công đối với hàng đấu giá thì hoàn 100% hoa hồng; phí ký gửi không hoàn theo trường hợp này. Phí đã bao gồm thuế, chưa tách VAT trong giai đoạn thử nghiệm.

### 6.2 Thanh toán cho Seller

Tiền bán hàng được giữ đến khi đơn giao thành công và hết 7 ngày đổi trả mà không có yêu cầu đang xử lý, rồi mới chi cho Seller sau khi trừ phí và các khoản Seller tạm chịu. Đơn COD chỉ được chi sau khi bộ phận tài chính đối soát được tiền từ đơn vị vận chuyển; nếu có sự cố hoặc tiền về chậm hơn 7 ngày, khoản chi được giữ lại và nền tảng không ứng trước.

### 6.3 Hành vi bị cấm

- Đăng hàng giả, hàng cấm, hàng vi phạm sở hữu trí tuệ hoặc mô tả sai sự thật.
- Tạo tài khoản phụ hoặc thông đồng để đẩy giá, thắng đấu giá rồi bỏ thanh toán để nhận tiền cọc.
- Can thiệp trái phép vào hệ thống, dùng công cụ tự động để gian lận bid, thu thập dữ liệu người dùng.
- Giao dịch ngoài nền tảng để né phí, hoặc gửi thông tin bạn không có quyền cung cấp.

Vi phạm có thể bị trừ điểm uy tín, hạn chế hoặc khóa tài khoản, giữ tiền đang chờ chi và chuyển cơ quan chức năng khi cần.

### 6.4 Trách nhiệm của Luna Cyana

Luna Cyana là nền tảng trung gian, không phải bên bán hàng trừ hàng do chính Luna Cyana đứng tên bán. Nền tảng không bảo đảm phiên nào bán được, không chịu trách nhiệm với sự gián đoạn ngoài tầm kiểm soát (mạng, đối tác thanh toán, vận chuyển), nhưng sẽ hỗ trợ xử lý theo các quy tắc ở trên và theo quy định pháp luật về bảo vệ người tiêu dùng.

### 6.5 Khiếu nại và giải quyết tranh chấp

Bạn gửi khiếu nại qua bộ phận hỗ trợ của Luna Cyana (**\\[Email/hotline hỗ trợ\\]**). Hai bên ưu tiên thương lượng; nếu không đạt, tranh chấp được giải quyết tại tòa án có thẩm quyền tại Việt Nam.

### 6.6 Thay đổi và luật áp dụng

Luna Cyana có thể cập nhật điều khoản và sẽ thông báo trên nền tảng ít nhất **\\[7\\]** ngày trước khi có hiệu lực; tiếp tục sử dụng là chấp nhận bản mới. Điều khoản này được điều chỉnh bởi pháp luật Việt Nam.

*Lưu ý: các mục trong ngoặc vuông [ ] là thông tin đơn vị vận hành cần điền. Văn bản dựa trên đặc tả nghiệp vụ v0.8 và chưa phải tư vấn pháp lý; nên nhờ luật sư rà soát trước khi công bố.*
`
