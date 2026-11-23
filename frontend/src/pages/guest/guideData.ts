// Nội dung trang Hướng dẫn. Bố cục lấy từ docs/stitch/Huong_dan_nguoi_mua.html và Huong_dan_nguoi_ban.html;
// quy tắc nghiệp vụ theo docs/Luna_Cyana_V0.8.md (Đặc tả v0.8, 21/11/2026).

export interface GuideStep {
  no: string
  title: string
  body: string
  /** Nhãn nhỏ dưới bước (người bán) */
  chip?: { icon: string; label: string }
  /** Mốc thời gian nổi bật bên trái số bước, ví dụ "1 GIỜ" */
  badge?: string
}

export interface GuideStage {
  icon: string
  stage: string
  title: string
  desc: string
  note?: string
  steps: GuideStep[]
  footer?: { icon: string; label: string }
}

export const BUYER_STAGES: GuideStage[] = [
  {
    icon: 'badge', stage: 'Giai đoạn 01', title: 'BẮT ĐẦU',
    desc: 'Tạo tài khoản người mua và hoàn thiện hồ sơ để giao dịch.',
    steps: [
      { no: '01', title: 'Đăng ký bằng Email', body: 'Điền email cá nhân để nhận mã xác minh. Người mua và người bán là hai tài khoản riêng.' },
      { no: '02', title: 'Xác thực OTP 6 số', body: 'Nhập mã gồm 6 chữ số gửi qua email. Mỗi mã chỉ dùng được một lần.' },
      { no: '03', title: 'Hoàn thiện hồ sơ', body: 'Cung cấp họ tên, số điện thoại và địa chỉ nhận hàng. Hồ sơ đầy đủ là điều kiện để đặt mua và tham gia đấu giá.' },
    ],
    footer: { icon: 'verified', label: 'Mỗi mã OTP chỉ dùng một lần' },
  },
  {
    icon: 'storefront', stage: 'Giai đoạn 02', title: 'MUA TRÊN SÀN',
    desc: 'Mua sản phẩm giá cố định đã được bộ phận kiểm duyệt duyệt nội dung.',
    steps: [
      { no: '01', title: 'Chọn sản phẩm', body: 'Bấm "Mua trên sàn" để đặt ngay một sản phẩm, hoặc thêm vào giỏ để gom nhiều sản phẩm, kể cả của nhiều người bán. Mỗi người bán tạo thành một đơn riêng.' },
      { no: '02', title: 'Thanh toán', body: 'Trả trước qua VNPAY (hệ thống giữ hàng 15 phút để bạn thanh toán, được thử lại trong thời gian đó) hoặc chọn COD trả tiền khi nhận hàng.' },
      { no: '03', title: 'Người bán xác nhận', body: 'Người bán có 1 giờ để xác nhận hoặc từ chối. Quá 1 giờ đơn tự được xác nhận. Người bán từ chối thì bạn được hoàn 100%.' },
      { no: '04', title: 'Giao hàng GHN', body: 'Người bán tạo vận đơn GHN trong 48 giờ. Giá trị khai báo bằng giá trị đơn hàng, phí bảo hiểm đã nằm trong phí vận chuyển.' },
      { no: '05', title: 'Đổi trả trong 7 ngày', body: 'Yêu cầu trả hàng trong 7 ngày kể từ khi nhận hàng nếu hàng sai mô tả, lỗi, thiếu hoặc hư khi vận chuyển. Bạn hủy đơn được khi GHN chưa lấy hàng.' },
    ],
    footer: { icon: 'lock_reset', label: 'Hủy trước khi GHN lấy hàng: hoàn 100%' },
  },
  {
    icon: 'gavel', stage: 'Giai đoạn 03', title: 'ĐẤU GIÁ',
    desc: 'Tham gia phiên đấu giá theo thời gian, giá cập nhật gần như tức thời.',
    steps: [
      { no: '01', title: 'Khóa tiền cọc', body: 'Cọc bằng 10% giá khởi điểm, làm tròn lên bội số 10.000 ₫ (ví dụ khởi điểm 100.000 ₫ thì cọc 10.000 ₫). Khóa một lần cho cả phiên, không đổi theo số lần trả giá.' },
      { no: '02', title: 'Trả giá thủ công hoặc tự động', body: 'Giá hợp lệ thấp nhất bằng giá hiện tại cộng một bước giá. Với đấu giá tự động, bạn nhập mức trần; hệ thống chỉ trả cao hơn đối thủ đúng một bước, trần được giữ bí mật và chỉ được nâng lên.' },
      { no: '03', title: 'Mua ngay', body: 'Phiên có giá Mua ngay thì nút Mua ngay hiện suốt phiên. Bấm Mua ngay là phiên kết thúc ngay, bạn thắng đúng giá đó và người khác được hoàn cọc.' },
      { no: '04', title: 'Kết thúc và thanh toán', body: 'Trả giá trong 10 phút cuối thì phiên được cộng thêm 3 phút. Thắng: thanh toán phần còn lại sau khi trừ cọc trong 24 giờ. Thua hoặc phiên không đạt giá sàn bảo lưu: được hoàn 100% cọc.' },
      { no: '05', title: 'Nhận hàng', body: 'Phiên Online do người bán gửi hàng qua GHN. Phiên Premium được xuất từ kho Luna Cyana, kèm ảnh "đã kiểm tra tại kho".' },
    ],
    footer: { icon: 'account_balance_wallet', label: 'Hoàn cọc 100% khi thua' },
  },
]

export const REPUTATION_ROWS = [
  { icon: 'how_to_reg', action: 'Điểm khởi đầu', points: '100 điểm', tone: 'good',
    detail: 'Mọi tài khoản người mua và người bán bắt đầu ở 100 điểm. Điểm tối đa là 100, tối thiểu là 0.' },
  { icon: 'task_alt', action: 'Đơn hoàn tất, qua 7 ngày không trả hàng', points: '+2 điểm', tone: 'good',
    detail: 'Cộng cho cả người mua và người bán, kể cả đơn đấu giá. Tối đa 10 điểm mỗi ngày; đã đủ 100 điểm thì không cộng thêm.' },
  { icon: 'cancel', action: 'Từ chối nhận hàng COD / người bán hủy đơn từ giờ 24 đến 48', points: '-10 điểm', tone: 'bad',
    detail: 'Người mua từ chối nhận hàng COD bị trừ 10 điểm và chịu phí gửi trả. Người bán hủy đơn từ giờ 24 đến 48 bị trừ 10 điểm, trừ khi bất khả kháng đã được xác minh.' },
  { icon: 'money_off', action: 'Thắng đấu giá không thanh toán / người bán không tạo vận đơn sau 72 giờ', points: '-20 điểm', tone: 'bad',
    detail: 'Người thắng không thanh toán trong 24 giờ bị tịch thu 100% cọc. Người bán chưa tạo vận đơn sau 72 giờ thì đơn tự hủy, hoàn tiền cho người mua.' },
  { icon: 'gpp_bad', action: 'Hàng ký gửi Premium bị từ chối', points: '-30 điểm', tone: 'bad',
    detail: 'Hàng tới kho sai khác nghiêm trọng hoặc nghi hàng giả. Từ 20 đến 49 điểm: tạm hạn chế trả giá, đăng bán và ký gửi mới. Dưới 20 điểm: tài khoản tự khóa và báo Admin. Khiếu nại điểm trong 7 ngày qua bộ phận hỗ trợ.' },
] as const

export const BUYER_FAQ = [
  { q: 'Tiền cọc đấu giá được tính và hoàn trả như thế nào?',
    a: 'Cọc bằng 10% giá khởi điểm, làm tròn lên bội số 10.000 ₫, và là một mức cố định cho cả phiên. Bạn khóa cọc một lần trước khi trả giá, đấu giá tự động hoặc Mua ngay. Nếu bạn không thắng, phiên không đạt giá sàn bảo lưu hoặc phiên bị hủy, bạn được hoàn 100% cọc khi phiên kết thúc.' },
  { q: 'Chính sách trả hàng trong 7 ngày hoạt động ra sao?',
    a: 'Bạn gửi yêu cầu trong 7 ngày kể từ khi giao hàng thành công, với lý do sai mô tả, hàng lỗi, thiếu hàng hoặc hư khi vận chuyển. Bộ phận hỗ trợ xem bằng chứng và phân loại; người bán được phản hồi trước khi có quyết định. Yêu cầu được chấp nhận thì bạn có 7 ngày để gửi hàng về, người bán chịu phí gửi trả. Không có hoàn tiền một phần mà vẫn giữ hàng; hàng đấu giá chỉ trả nguyên cả lô.' },
  { q: 'Hàng bị hư khi vận chuyển thì xử lý thế nào?',
    a: 'Mọi vận đơn GHN đều khai giá bằng giá trị đơn hàng, phí bảo hiểm nằm trong phí vận chuyển. Hãy quay video hoặc chụp ảnh khi mở hàng. Nếu hàng hư do vận chuyển, GHN chịu trách nhiệm, người bán không phải trả phí gửi trả và bạn vẫn được hoàn tiền theo luồng trả hàng.' },
  { q: 'Thời hạn thanh toán sau khi thắng đấu giá là bao lâu?',
    a: 'Bạn có 24 giờ để thanh toán phần còn lại (giá thắng trừ tiền cọc). Quá 24 giờ, giao dịch đóng lại, bạn mất 100% cọc và bị trừ 20 điểm uy tín. Nếu lỗi do cổng thanh toán hoặc hệ thống, nhân viên sẽ xác minh trước, không tự động phạt.' },
  { q: "Tôi có thể hủy đơn 'Mua trên sàn' sau khi đã thanh toán không?",
    a: 'Được, khi GHN chưa lấy hàng từ người bán. Người bán chấp thuận thì đơn hủy, bạn được hoàn 100% tiền đã trả và không bị trừ điểm. Khi GHN đã lấy hàng thì không hủy được nữa; nếu không muốn giữ hàng, bạn dùng luồng trả hàng. Từ chối nhận hàng COD bị trừ 10 điểm uy tín.' },
]

export const SELLER_STAGES: GuideStage[] = [
  {
    icon: 'person_add', stage: 'Giai đoạn 01', title: 'Tạo tài khoản người bán', note: 'Bước đầu tiên',
    desc: 'Tạo tài khoản người bán và hoàn thiện hồ sơ.',
    steps: [
      { no: '01', title: 'Đăng ký bằng email', body: 'Tài khoản người bán tách riêng với tài khoản người mua.', chip: { icon: 'mail', label: 'Khởi tạo nhanh' } },
      { no: '02', title: 'Xác thực mã OTP', body: 'Nhập mã OTP gửi về email để kích hoạt tài khoản. Mỗi mã chỉ dùng được một lần.', chip: { icon: 'pin', label: 'Mã bảo mật 1 lần' } },
      { no: '03', title: 'Hoàn thiện hồ sơ', body: 'Bổ sung họ tên, số điện thoại và địa chỉ lấy hàng. Hồ sơ đủ thông tin mới đăng được sản phẩm.', chip: { icon: 'assignment_ind', label: 'Bắt buộc hoàn tất' } },
      { no: '04', title: 'Vào Kênh người bán', body: 'Quản lý hai kho (bán trực tiếp và ký gửi đấu giá), đơn bán và yêu cầu ký gửi.', chip: { icon: 'dashboard', label: 'Sẵn sàng niêm yết' } },
    ],
  },
  {
    icon: 'inventory_2', stage: 'Giai đoạn 02', title: 'Đưa sản phẩm lên sàn', note: 'Một form cho cả hai kho',
    desc: 'Mọi sản phẩm phải được bộ phận kiểm duyệt (REVIEW) duyệt trước khi bán hoặc ký gửi.',
    steps: [
      { no: '01', title: 'Chọn kho',
        body: 'Kho bán trực tiếp: niêm yết giá cố định, người mua đặt qua "Mua trên sàn" hoặc giỏ hàng. Kho ký gửi đấu giá: nguồn sản phẩm để gửi yêu cầu đấu giá Online hoặc Premium. Hai kho tách biệt; muốn đổi kênh bán thì tạo hồ sơ ở kho kia và được duyệt lại.',
        chip: { icon: 'info', label: 'Hai kho tách biệt' } },
      { no: '02', title: 'Lập hồ sơ 3 bước',
        body: 'B1 · Hình ảnh: 3 đến 10 ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 2 MB, chọn 1 ảnh bìa. B2 · Thông tin: tên, 1 trong 15 danh mục, mô tả 25 đến 2.000 ký tự; tình trạng sản phẩm bắt buộc với hàng ký gửi; khai Brand hoặc Serial thì phải có ít nhất 1 ảnh chụp rõ nhãn hiệu hoặc số serial. B3 · Giá và số lượng: có Serial thì số lượng khóa bằng 1; hàng ký gửi không khai giá đấu giá ở bước này.',
        chip: { icon: 'photo_camera', label: '3–10 ảnh, không TIFF' } },
      { no: '03', title: 'Bộ phận kiểm duyệt xét duyệt',
        body: 'Kết quả là "Phê duyệt" hoặc "Không đạt yêu cầu" kèm góp ý. Bạn được sửa và gửi lại không giới hạn số lần. Sửa nội dung sản phẩm đang bán (tên, mô tả, ảnh, danh mục, tình trạng) tạo bản chỉnh sửa chờ duyệt, bản cũ vẫn hiển thị trong lúc chờ. Giá và số lượng hàng bán trực tiếp sửa được ngay, không cần duyệt.',
        chip: { icon: 'verified', label: 'Không giới hạn số lần nộp lại' } },
    ],
  },
  {
    icon: 'payments', stage: 'Giai đoạn 03', title: 'Bán trên sàn (giá cố định)', note: 'Mốc thời gian tính từ lúc người mua đặt',
    desc: 'Xác nhận, giao hàng và nhận tiền cho đơn "Mua trên sàn".',
    steps: [
      { no: '01', title: 'Niêm yết', body: 'Sản phẩm đã duyệt hiển thị ở mục Mua trên sàn và kết quả tìm kiếm.', chip: { icon: 'visibility', label: 'Hiển thị ngay' } },
      { no: '02', title: 'Xác nhận đơn', badge: '1 giờ', body: 'Bạn có 1 giờ để xác nhận hoặc từ chối (từ chối không bị trừ điểm). Quá 1 giờ đơn tự được xác nhận. Từ giờ 1 đến 24 vẫn hủy được nếu GHN chưa lấy hàng, không bị trừ điểm; từ giờ 24 đến 48 hủy bị trừ 10 điểm; sau 48 giờ không hủy được nữa.', chip: { icon: 'schedule', label: 'Tự xác nhận sau 1 giờ' } },
      { no: '03', title: 'Tạo vận đơn GHN', badge: '48 giờ', body: 'Tạo vận đơn trong 48 giờ, khai giá bằng giá trị đơn và chụp ảnh đóng gói. Quá 72 giờ chưa có vận đơn thì đơn tự hủy và bị trừ 20 điểm. Đã tạo vận đơn đúng hạn mà GHN không lấy hàng thì không bị phạt.', chip: { icon: 'warning', label: 'Trừ 20 điểm nếu quá 72 giờ' } },
      { no: '04', title: 'Nhận tiền', badge: '+7 ngày', body: 'Tiền hàng trừ phí sàn (6% giá hàng + 3.000 ₫ mỗi đơn) được cộng vào ví sau 7 ngày kể từ khi giao thành công, khi không có yêu cầu trả hàng đang xử lý. Đơn COD chờ đối soát tiền thu hộ từ GHN.', chip: { icon: 'lock_open', label: 'Giữ tiền 7 ngày' } },
    ],
  },
  {
    icon: 'account_balance', stage: 'Giai đoạn 04', title: 'Ký gửi và mở phiên đấu giá', note: 'Online hoặc Premium',
    desc: 'Bộ phận đấu giá (AUCTION) thẩm định, báo giá và lập phiên; bạn không tự lên lịch phiên.',
    steps: [
      { no: '1', title: 'Chọn sản phẩm đã duyệt', badge: 'Lựa chọn', body: 'Chọn sản phẩm đã được duyệt trong Kho ký gửi và gửi yêu cầu dịch vụ. Sản phẩm không bị duyệt lại nội dung.', chip: { icon: 'done_all', label: 'Đã duyệt vào kho ký gửi' } },
      { no: '2', title: 'Chọn dịch vụ', badge: 'Hình thức', body: 'Online: bạn giữ hàng, chỉ gửi đi sau khi người thắng thanh toán đủ. Premium: gửi hàng vào kho Luna Cyana; nhân viên kho nhận hàng, chụp ảnh xác nhận và kiểm tra theo checklist.', chip: { icon: 'security', label: '2 hình thức' } },
      { no: '3', title: 'Nhận báo giá', badge: 'Trong 2 ngày', body: 'Bộ phận đấu giá gửi báo giá gồm giá thị trường, giá khởi điểm (tối thiểu 100.000 ₫), giá sàn bảo lưu, giá Mua ngay (nếu có, phải cao hơn giá sàn bảo lưu), bước giá và phí ký gửi.', chip: { icon: 'price_change', label: 'Giá sàn bảo lưu bắt buộc' } },
      { no: '4', title: 'Phản hồi báo giá', badge: 'Quyết định', body: 'Chọn 1 trong 3: "Đồng ý", "Yêu cầu xem xét lại giá sàn bảo lưu" hoặc "Rút sản phẩm". Yêu cầu xem xét lại tạo báo giá mới, báo giá cũ hết hiệu lực.', chip: { icon: 'handshake', label: '3 lựa chọn' } },
      { no: '5', title: 'Trả phí và lên lịch', badge: 'Khởi tạo', body: 'Đồng ý thì thanh toán toàn bộ phí ký gửi. Online: bộ phận đấu giá xếp lịch phiên. Premium: gửi hàng về kho theo mã theo dõi, kho nhận hàng xong thì bộ phận đấu giá kiểm tra trong 1 ngày làm việc rồi xếp lịch.', chip: { icon: 'notifications_active', label: 'Không mở phiên trước khi trả phí' } },
    ],
  },
]

export const SELLER_FEES = [
  { icon: 'storefront', name: 'Phí bán trên sàn', sub: 'Đơn "Mua trên sàn" (giá cố định)',
    rate: '6% + 3.000 ₫', rateNote: 'mỗi đơn', when: 'Tính trên giá hàng, không tính phí vận chuyển. Trả hàng một phần: hoàn 6% phần trả, giữ 3.000 ₫. Hủy hoặc hoàn cả đơn: phí bằng 0.', at: 'Trừ vào tiền giải ngân' },
  { icon: 'assignment', name: 'Phí ký gửi đấu giá', sub: 'Theo giá trị thị trường do bộ phận đấu giá thẩm định',
    rate: 'Online 99k / 199k / 299k', rateNote: 'Premium 299k / 499k / 999k', when: 'Ba bậc: dưới 5 triệu, từ 5 đến dưới 20 triệu, từ 20 triệu trở lên. Phí đã gồm thuế (nếu có). Không hoàn khi phiên không đạt giá sàn bảo lưu. Rút Online sau khi đã trả phí, trước khi xếp lịch: giữ 20%, hoàn 80%.', at: 'Trả trước khi lên lịch phiên' },
  { icon: 'gavel', name: 'Hoa hồng đấu giá', sub: 'Khi phiên bán được',
    rate: '6% giá chốt', rateNote: 'hoặc giá Mua ngay', when: 'Chỉ thu khi phiên bán được. Người mua trả hàng thành công thì hoàn 100% hoa hồng, phí ký gửi không hoàn.', at: 'Trừ vào tiền giải ngân' },
  { icon: 'replay', name: 'Tái đấu giá', sub: 'Sau khi phiên không đạt giá sàn hoặc người thắng không thanh toán',
    rate: '0 ₫', rateNote: 'Miễn phí 1 lần', when: 'Bộ phận đấu giá hỏi bạn có muốn tái đấu giá không. Không muốn thì được hoàn phí ký gửi (chỉ một lần). Từ lần tái đấu giá thứ hai, phí tính như bình thường.', at: 'Bộ phận đấu giá lập lịch lại' },
]

export const SELLER_FAQ: { q: string; icon: string; intro: string; points: string[] }[] = [
  { icon: 'badge', q: 'Điều kiện để trở thành người bán tại Luna Cyana là gì?',
    intro: 'Luna Cyana không yêu cầu định danh eKYC tự động. Bạn chỉ cần:',
    points: [
      'Đăng ký tài khoản người bán bằng email và xác minh OTP.',
      'Hoàn thiện hồ sơ: họ tên, số điện thoại, địa chỉ lấy hàng.',
      'Giữ điểm uy tín từ 50 trở lên để đăng sản phẩm và ký gửi mới (từ 20 đến 49 điểm chỉ còn cập nhật được số lượng sản phẩm đã đăng).',
    ] },
  { icon: 'local_shipping', q: 'Hàng bị hư khi vận chuyển qua GHN thì ai chịu?',
    intro: 'Mọi vận đơn GHN khai giá bằng giá trị đơn hàng; hệ thống tự điền, bạn không sửa thấp hơn được.',
    points: [
      'Chụp ảnh đóng gói trước khi giao cho GHN; người mua quay video hoặc chụp ảnh khi mở hàng.',
      'Bộ phận hỗ trợ phân loại "hư do vận chuyển" hay "lỗi từ đầu". Hư do vận chuyển thì GHN chịu trách nhiệm và bạn không phải trả phí gửi trả.',
      'Trong lúc chờ GHN xử lý, bạn tạm chịu phần hoàn cho người mua; tiền bồi thường của GHN (nếu có) thuộc về bạn.',
    ] },
  { icon: 'gavel', q: 'Người thắng đấu giá không thanh toán thì sao?',
    intro: 'Người thắng có 24 giờ để thanh toán phần còn lại. Quá hạn vì lỗi cá nhân:',
    points: [
      'Người thắng mất 100% tiền cọc: 70% chuyển cho bạn, 30% cho nền tảng; người thắng bị trừ 20 điểm uy tín.',
      'Giao dịch đóng lại, không mời người trả giá cao thứ hai.',
      'Bộ phận đấu giá hỏi bạn có muốn tái đấu giá miễn phí một lần không; không muốn thì được hoàn phí ký gửi.',
    ] },
  { icon: 'account_balance_wallet', q: 'Khi nào tôi nhận được tiền bán hàng?',
    intro: 'Tiền được giải ngân vào ví người bán khi đủ điều kiện:',
    points: [
      'Đơn đã giao thành công và qua 7 ngày không có yêu cầu trả hàng đang xử lý.',
      'Đơn COD đã được bộ phận tài chính đối soát tiền thu hộ từ GHN; GHN chuyển chậm thì khoản giải ngân chờ theo.',
      'Số tiền nhận = tiền hàng trừ phí sàn hoặc hoa hồng và các khoản bạn tạm chịu, cộng tiền bồi thường thuộc về bạn.',
    ] },
  { icon: 'undo', q: 'Ký gửi Online đã trả phí rồi muốn rút thì sao?',
    intro: 'Bạn rút được khi phiên chưa được xếp lịch. Phí xử lý theo thời điểm rút:',
    points: [
      'Chưa trả phí dịch vụ: rút miễn phí, không mất gì.',
      'Đã trả phí, phiên chưa xếp lịch: Luna Cyana giữ 20% phí cho phần việc thẩm định đã làm, hoàn 80% vào ví người bán. Ví dụ phí 199.000 ₫: giữ 39.800 ₫, hoàn 159.200 ₫.',
      'Phiên đã xếp lịch: không tự rút được; muốn dừng phải qua luồng hủy phiên của bộ phận đấu giá.',
      'Sản phẩm vẫn nằm trong kho ký gửi, bạn có thể đăng ký ký gửi lại sau (tính phí như lần mới).',
    ] },
  { icon: 'lock', q: 'Ký gửi Premium vận hành thế nào và rút giữa chừng có mất phí không?',
    intro: 'Sau khi bạn trả phí Premium, hệ thống tạo đơn gửi hàng về kho có mã theo dõi chung với nhân viên kho:',
    points: [
      'Nhân viên kho nhận hàng, chụp ảnh xác nhận và kiểm tra 4 mục: đúng sản phẩm đã khai, đủ phụ kiện, không hư hỏng ngoài ảnh hồ sơ, không nghi hàng giả. Có sai khác thì bộ phận đấu giá quyết định điều chỉnh báo giá, cho rút, hoặc từ chối (không hoàn phí, trừ 30 điểm).',
      'Rút khi hàng chưa tới kho: hoàn 100% phí. Rút khi hàng đã tới kho, chưa xếp lịch: giữ 20% phí kiểm định, hoàn 80%, bạn chịu phí gửi trả.',
      'Phiên đã xếp lịch thì không tự rút được; muốn dừng phải qua luồng hủy phiên của bộ phận đấu giá.',
    ] },
]
