// Nội dung trang Hướng dẫn — lấy từ docs/stitch/Huong_dan_nguoi_mua.html và Huong_dan_nguoi_ban.html.

export interface GuideStep {
  no: string
  title: string
  body: string
  /** Nhãn nhỏ dưới bước (người bán) */
  chip?: { icon: string; label: string }
  /** Mốc thời gian nổi bật bên trái số bước, ví dụ "30 PHÚT" */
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
    desc: 'Khởi tạo danh tính hội viên & thẩm định năng lực lưu ký bảo mật cao cấp.',
    steps: [
      { no: '01', title: 'Đăng ký bằng Email', body: 'Điền địa chỉ email cá nhân chính chủ để tiếp nhận liên kết kích hoạt nhanh chóng và tài liệu pháp lý định kỳ.' },
      { no: '02', title: 'Xác thực OTP 6 số', body: 'Nhập mã bảo mật 6 chữ số gửi qua email. Mỗi mã chỉ có hiệu lực duy nhất trong 5 phút để bảo vệ chống giả mạo.' },
      { no: '03', title: 'Hoàn thiện hồ sơ hội viên', body: 'Cung cấp họ tên, số điện thoại liên hệ và địa chỉ nhận hàng tiêu chuẩn để kích hoạt tài khoản hợp lệ trên toàn hệ sinh thái.' },
    ],
    footer: { icon: 'verified', label: 'Bảo mật cấp độ viễn thông quốc gia' },
  },
  {
    icon: 'flash_on', stage: 'Giai đoạn 02', title: 'MUA NGAY',
    desc: 'Giao dịch chốt giá cố định với quỹ ký gửi Escrow giám định độc lập.',
    steps: [
      { no: '01', title: 'Chọn sản phẩm', body: 'Khám phá 15 danh mục xa xỉ, tra cứu chứng thư kiểm định độc bản và ngắm nhìn hình ảnh thực tế siêu phân giải.' },
      { no: '02', title: 'Thanh toán tức thì', body: 'Quét an toàn qua VNPAY-QR (hệ thống giữ hàng 15 phút để người mua chuyển khoản) hoặc chọn hình thức COD đối soát.' },
      { no: '03', title: 'Người bán xác nhận', body: 'Người bán có 30 phút để xác nhận; hệ thống tự động xác nhận sau 30 phút nhằm giữ vững tiến độ vận đơn quốc nội.' },
      { no: '04', title: 'Giao hàng GHN Express', body: 'GHN tiếp nhận vật phẩm, niêm phong túi chuyên dụng và kích hoạt gói bảo hiểm cao cấp kèm mã tracking thời gian thực.' },
      { no: '05', title: 'Đổi trả an tâm 7 ngày', body: 'Hỗ trợ khiếu nại và hoàn tiền 100% trong 7 ngày nếu sai mô tả hoặc hư tổn. Người mua được hủy đơn tự do trước khi GHN lấy hàng.' },
    ],
    footer: { icon: 'lock_reset', label: 'Bảo hiểm 100% giá trị hiện vật' },
  },
  {
    icon: 'gavel', stage: 'Giai đoạn 03', title: 'ĐẤU GIÁ',
    desc: 'Tham gia sàn đấu giá trực tiếp theo thời gian thực minh bạch, công bằng.',
    steps: [
      { no: '01', title: 'Khóa tiền đặt cọc', body: 'Ký quỹ 10% giá khởi điểm của lô đấu giá (tối thiểu 5.000.000 ₫) vào Escrow Vault để nhận quyền gõ búa.' },
      { no: '02', title: 'Đặt giá thủ công', body: 'Nhập giá trực tiếp theo quy tắc: ≥ Giá hiện tại + Bước giá. Sàn nghiêm cấm bot can thiệp hay tự động gõ búa ảo.' },
      { no: '03', title: 'Cơ chế Mua ngay (Buy Now)', body: 'Nếu phiên được thiết lập giá Mua ngay, người mua có quyền chốt sở hữu trực tiếp để kết thúc phiên tức thì.' },
      { no: '04', title: 'Kết thúc & Thanh toán', body: 'Nếu THẮNG: thanh toán số dư trong 24 giờ. Nếu THUA hoặc KHÔNG ĐẠT GIÁ SÀN: Luna Cyana giải phóng 100% tiền cọc về tài khoản.' },
      { no: '05', title: 'Nhận hàng uy tín', body: 'Phiên Online qua GHN Express có bảo hiểm; phiên Premium Vault được bàn giao trực tiếp từ kho niêm phong Luna Cyana kèm hộp sổ thẻ.' },
    ],
    footer: { icon: 'account_balance_wallet', label: 'Hoàn cọc tự động 100% khi thua' },
  },
]

export const REPUTATION_ROWS = [
  { icon: 'how_to_reg', action: 'Khởi điểm tạo tài khoản', points: '+100 điểm', tone: 'good',
    detail: 'Mặc định cấp cho tài khoản người dùng sau khi xác thực thành công OTP 6 số và cập nhật đầy đủ hồ sơ liên hệ.' },
  { icon: 'task_alt', action: 'Hoàn tất giao dịch thành công', points: '+2 điểm', tone: 'good',
    detail: 'Cộng ngay sau khi đơn hàng Mua ngay hoặc Đấu giá được người mua nhận hàng thành công và qua thời hạn khiếu nại.' },
  { icon: 'cancel', action: 'Hủy đơn hàng sai quy định', points: '-10 điểm', tone: 'bad',
    detail: 'Áp dụng khi người mua tự ý hủy đơn sau khi GHN Express đã đóng gói điều phối hoặc từ chối nhận hàng không có lý do chính đáng.' },
  { icon: 'money_off', action: 'Thắng đấu giá nhưng không thanh toán trong 24 giờ', points: '-20 điểm', tone: 'bad',
    detail: 'Người mua vi phạm sẽ bị tịch thu 100% số tiền cọc đã khóa, đồng thời hạ hạng mức tham gia các phiên đấu giá cao cấp tiếp theo.' },
  { icon: 'gpp_bad', action: 'Vi phạm chính sách nghiêm trọng', points: '-30 điểm', tone: 'bad',
    detail: 'Hành vi gian lận thông tin định danh, cấu kết đẩy giá bất thường hoặc phá vỡ quy chế sàn. Khi điểm uy tín dưới 60, tài khoản sẽ bị đình chỉ vĩnh viễn.' },
] as const

export const BUYER_FAQ = [
  { q: 'Tiền đặt cọc đấu giá được quản lý và hoàn trả như thế nào?',
    a: 'Tiền đặt cọc (tối thiểu 5.000.000 ₫ hoặc 10% giá khởi điểm) được giữ bảo đảm tại quỹ tín thác Escrow Luna Cyana. Nếu bạn không thắng phiên đấu giá hoặc phiên không đạt mức giá sàn của chủ nhân, hệ thống ngân hàng liên kết sẽ tự động giải tỏa và hoàn trả 100% số tiền cọc về tài khoản của bạn ngay khi phiên khép lại mà không thu bất kỳ khoản phí trung gian nào.' },
  { q: 'Chính sách đổi trả và hoàn tiền 7 ngày hoạt động ra sao?',
    a: 'Người mua được bảo vệ bằng quyền khiếu nại trong vòng 7 ngày kể từ thời điểm ký nhận bưu kiện từ GHN Express. Trường hợp sản phẩm có sai khác so với hồ sơ thẩm định hình ảnh, bị tổn hại cơ lý tính trong lúc vận chuyển hoặc thiếu phụ kiện niêm phong, Luna Cyana lập tức kích hoạt thanh tra thu hồi và hoàn trả 100% giá trị giao dịch vào tài khoản khách hàng.' },
  { q: 'Cơ chế bảo hiểm vận chuyển của GHN Express được kích hoạt khi nào?',
    a: 'Tất cả hiện vật bàn giao qua GHN Express trên sàn đều được bắt buộc kích hoạt gói bảo hiểm hàng hóa giá trị cao. Bưu kiện được đóng gói bằng hộp chống sốc chuyên dụng và dán tem niêm phong Luna Cyana hologram. Trong suốt quá trình lưu thông, vị trí kiện hàng được cập nhật thời gian thực trên bản đồ định vị của đơn hàng.' },
  { q: 'Thời hạn thanh toán sau khi thắng đấu giá là bao lâu?',
    a: 'Sau khi tiếng búa chung cuộc vang lên và bạn được công nhận là người trả giá cao nhất, bạn có chính xác 24 giờ để thanh toán phần giá trị còn lại (sau khi đã trừ khoản ký cọc 10%). Nếu quá 24 giờ người mua không hoàn tất thủ tục chuyển khoản, giao dịch sẽ bị hủy bỏ, mất quyền sở hữu lô hàng và bị trừ 20 điểm uy tín cá nhân.' },
  { q: "Tôi có thể hủy đơn hàng 'Mua ngay' sau khi đã bấm thanh toán không?",
    a: 'Người mua hoàn toàn có quyền chủ động bấm "Hủy đơn hàng" trực tiếp trên giao diện quản lý khi đơn vị vận chuyển GHN Express chưa đến lấy hàng từ người bán. Trong giai đoạn này, tiền hoàn sẽ được hoàn trả đầy đủ mà không áp dụng điểm phạt uy tín. Tuy nhiên, nếu GHN đã tiếp nhận kiện hàng, việc đơn phương từ chối nhận sẽ bị tính là vi phạm quy định sàn (-10 điểm uy tín).' },
]

export const SELLER_STAGES: GuideStage[] = [
  {
    icon: 'person_add', stage: 'Giai đoạn 01', title: 'Tạo tài khoản người bán', note: 'Bước đầu tiên',
    desc: 'Khởi tạo danh tính đối tác & thiết lập quyền hạn vận hành Kênh người bán.',
    steps: [
      { no: '01', title: 'Đăng ký bằng email', body: 'Đăng ký tài khoản người bán bằng email cá nhân hoặc hòm thư pháp nhân chính thức của tổ chức.', chip: { icon: 'mail', label: 'Khởi tạo nhanh' } },
      { no: '02', title: 'Xác thực mã OTP', body: 'Nhập mã OTP gửi về email để kích hoạt tài khoản. Lưu ý mỗi mã xác thực chỉ có hiệu lực sử dụng 1 lần duy nhất.', chip: { icon: 'pin', label: 'Mã bảo mật 1 lần' } },
      { no: '03', title: 'Hoàn thiện hồ sơ', body: 'Bổ sung đầy đủ họ tên, số điện thoại liên hệ và địa chỉ kho/nhận hàng — bắt buộc hoàn tất đủ thông tin mới có thể đăng sản phẩm.', chip: { icon: 'assignment_ind', label: 'Bắt buộc hoàn tất' } },
      { no: '04', title: 'Vào Kênh người bán', body: 'Đăng nhập tài khoản và truy cập Kênh người bán để bắt đầu niêm yết hiện vật, quản lý kho ký gửi và đấu giá.', chip: { icon: 'dashboard', label: 'Sẵn sàng niêm yết' } },
    ],
  },
  {
    icon: 'inventory_2', stage: 'Giai đoạn 02', title: 'Đưa Sản Phẩm Lên Sàn', note: 'Quy trình chuẩn hóa',
    desc: 'Tạo lập hồ sơ minh bạch & thẩm định bảo chứng đa tầng.',
    steps: [
      { no: '01', title: 'Lựa chọn phân loại kho lưu ký',
        body: 'Người bán quyết định luồng phân phối ngay từ bước khởi tạo: Kho Bán Trực Tiếp (Fixed-Price) — niêm yết giá cố định theo đơn vị chiếc/bộ, người mua thanh toán tức thì qua giỏ hàng; hoặc Kho Ký Gửi Đấu Giá (Auction Vault) — dành cho hiện vật sưu tập quý hiếm cần thẩm định chuyên sâu trước phiên. Hai kho vận hành theo cơ chế pháp lý riêng biệt; muốn chuyển đổi hình thức, chủ sở hữu cần đóng hồ sơ hiện tại và tạo mới.',
        chip: { icon: 'info', label: 'Quy chế phân tách kho' } },
      { no: '02', title: 'Quy trình lập hồ sơ di sản 3 giai đoạn',
        body: 'B1 · Hình ảnh & giám định thị giác: tối thiểu 5 hình chụp studio đa góc độ (mặt trước, sau, đáy, dấu mộc triện, số serial/chữ ký), chỉ định 1 hình bìa. B2 · Thông số & danh mục: chọn chính xác 1 trong 15 phân ngành cố định, nộp bản tường trình tình trạng (Condition Report). B3 · Định mức giá & cơ số: thiết lập giá niêm yết (₫) hoặc giá kỳ vọng; hiện vật có số serial hoặc độc bản thì số lượng mặc định khóa bằng 1.',
        chip: { icon: 'photo_camera', label: 'Chứng thư giám định' } },
      { no: '03', title: 'Phê duyệt bởi Hội đồng Giám sát Thẩm định',
        body: 'Đội ngũ chuyên gia đối chiếu cơ sở dữ liệu nguồn gốc. Hồ sơ đạt tiêu chuẩn nhận huy hiệu chứng thực và tự động đồng bộ vào cổng giao dịch. Nếu cần bổ sung minh chứng, chuyên viên thẩm định sẽ phản hồi kèm báo cáo chi tiết. Người bán được hiệu chỉnh và nộp lại không giới hạn số lần.',
        chip: { icon: 'verified', label: 'Không giới hạn số lần nộp lại' } },
    ],
  },
  {
    icon: 'payments', stage: 'Giai đoạn 03', title: 'Vận Hành Bán Trực Tiếp (Fixed-Price)', note: 'Tối ưu tự động hóa',
    desc: 'Quy chuẩn luân chuyển đơn hàng Mua Ngay & khóa quỹ bảo chứng.',
    steps: [
      { no: '01', title: 'Niêm yết công khai', body: 'Sau khi duyệt, hiện vật tự động hiển thị trên phân khu Mua Ngay và hệ thống tìm kiếm thời gian thực toàn cầu.', chip: { icon: 'visibility', label: 'Thời gian thực' } },
      { no: '02', title: 'Xác nhận lệnh đặt', badge: '30 phút', body: 'Người bán chủ động kiểm tra trạng thái kiện hàng và xác nhận trong 30 phút. Hết thời hạn, thuật toán trung tâm tự kích hoạt duyệt.', chip: { icon: 'schedule', label: 'Tự động xác nhận' } },
      { no: '03', title: 'Bàn giao GHN Express', badge: '48 giờ', body: 'Đóng gói niêm phong chuẩn Luna Cyana và bàn giao vận chuyển GHN trong 48 giờ. Trễ 72h đơn bị hủy và phạt 20 điểm uy tín.', chip: { icon: 'warning', label: 'Trừ 20 điểm nếu > 72h' } },
      { no: '04', title: 'Tất toán quỹ ký gửi', badge: '+7 ngày', body: 'Tiền bán hàng tự động giải phóng vào ví tài khoản sau 7 ngày kể từ lúc phát hành thành công, khi không có tranh chấp và COD hoàn tất.', chip: { icon: 'lock_open', label: 'Giải phóng Escrow' } },
    ],
  },
  {
    icon: 'account_balance', stage: 'Giai đoạn 04', title: 'Ký Gửi & Mở Phiên Đấu Giá Hẹn Giờ', note: 'Quy trình thượng lưu',
    desc: 'Bảo hộ vật phẩm cao cấp, thiết lập giá sàn & khai mở phòng đấu giá trực tuyến.',
    steps: [
      { no: '1', title: 'Hiện vật đã duyệt', badge: 'Lựa chọn', body: 'Truy cập Kho đấu giá của bạn, lựa chọn bảo vật đã vượt qua vòng sơ khảo chuyên môn.', chip: { icon: 'done_all', label: 'Trạng thái: Khả dụng' } },
      { no: '2', title: 'Phương thức phiên', badge: 'Mô thức', body: 'Online Auction: người bán tự bảo quản. Premium Vault: gửi lưu kho kiên cố Luna Cyana.', chip: { icon: 'security', label: '2 mô hình đấu giá' } },
      { no: '3', title: 'Bảng đề xuất giá', badge: 'Trong 48 giờ', body: 'Hội đồng gửi phương án chi tiết: giá khởi điểm, giá sàn bảo lưu, giá Mua ngay (Buy Now), bước giá & phí biểu thị.', chip: { icon: 'price_change', label: 'Bảo vệ giá tối thiểu' } },
      { no: '4', title: 'Phản hồi định mức', badge: 'Quyết định', body: 'Chủ sở hữu chọn 1 trong 3 quyền: "Đồng ý", "Đề xuất sửa giá sàn" hoặc "Hủy niêm yết" nếu không thống nhất.', chip: { icon: 'handshake', label: 'Đồng thuận 100%' } },
      { no: '5', title: 'Đóng phí & Mở sàn', badge: 'Khởi tạo', body: 'Thanh toán phí dịch vụ, bàn giao vật phẩm (nếu chọn Vault) và hệ thống kích hoạt đồng hồ đếm ngược phòng đấu.', chip: { icon: 'notifications_active', label: 'Phát sóng công khai' } },
    ],
  },
]

export const SELLER_FEES = [
  { icon: 'storefront', name: 'Phí Bán Trực Tiếp (Fixed-Price)', sub: 'Đơn hàng mua ngay trong danh mục',
    rate: '6.0% + 3.000 ₫', when: 'Chỉ thu khi giao dịch vận chuyển và đối soát giao hàng thành công trọn vẹn.', at: 'Khấu trừ tự động vào giải ngân' },
  { icon: 'assignment', name: 'Phí Dịch Vụ Ký Gửi Đấu Giá', sub: 'Bảo hiểm, số hóa 3D & truyền thông phòng đấu',
    rate: 'Bậc giá thị trường', rateNote: 'Đang cập nhật biểu mẫu', when: 'Áp dụng theo nhóm phân loại hiện vật và dịch vụ lưu kho an ninh Vault.', at: 'Thanh toán trả trước khi lên lịch' },
  { icon: 'gavel', name: 'Hoa Hồng Đấu Giá Thành Công', sub: 'Phí hoa hồng búa gõ (Hammer Commission)',
    rate: '6.0% giá chốt phiên', when: 'Chỉ áp dụng và chỉ thu khi phiên đấu giá thành công vượt giá sàn bảo lưu của người bán.', at: 'Khấu trừ khi người thắng tất toán' },
  { icon: 'replay', name: 'Đấu Giá Lại (Re-Listing Guarantee)', sub: 'Bảo vệ rủi ro phiên không khớp lệnh',
    rate: '0 ₫', rateNote: 'Miễn phí 100%', when: 'Kích hoạt khi phiên đấu trước không đạt giá sàn bảo lưu hoặc người trả giá cao nhất vi phạm thanh toán.', at: 'Tái cấu trúc phiên không mất phí' },
]

export const SELLER_FAQ: { q: string; icon: string; intro: string; points: string[] }[] = [
  { icon: 'badge', q: 'Điều kiện để cá nhân hoặc tổ chức trở thành Người Bán chính thức tại Luna Cyana là gì?',
    intro: 'Để đảm bảo sự uy nghiêm và minh bạch cao cấp, người bán cần hoàn tất quy trình Định danh số eKYC Cấp 2, bao gồm:',
    points: [
      'Cung cấp Căn cước công dân gắn chip hoặc Hộ chiếu quốc tế hợp lệ.',
      'Liên kết tài khoản ngân hàng chính chủ tại Việt Nam (có tên trùng khớp với căn cước định danh).',
      'Ký kết Bản thỏa thuận Quy chế Niêm yết Di sản & Miễn trừ Trách nhiệm Hàng giả điện tử.',
      'Đối với doanh nghiệp/phòng tranh đấu giá thương mại: cần đính kèm Giấy phép đăng ký kinh doanh và Ủy quyền giám tuyển hợp pháp.',
    ] },
  { icon: 'local_shipping', q: 'Quy định bồi thường và xử lý rủi ro hàng hóa khi gửi qua đối tác vận chuyển GHN Express?',
    intro: 'Toàn bộ đơn hàng tạo qua nền tảng Luna Cyana đều được gắn kèm mã định danh Bảo hiểm Giá trị Khai báo Đặc biệt của GHN:',
    points: [
      'Nếu kiện hàng xảy ra nứt vỡ, móp méo hoặc thất lạc do lỗi vận chuyển có video đồng kiểm lúc giao: GHN và Luna Cyana cam kết bồi thường lên tới 100% giá trị khai báo được phê duyệt trên hợp đồng đơn hàng.',
      'Khuyến cáo đóng gói: người bán phải tuân thủ chuẩn đóng gói chống sốc kép (xốp nổ bóng khí tối thiểu 3 lớp bọc ngoài, chèn đệm góc và đặt trong hộp carton kép cứng hoặc kiện gỗ cố định với đồ gốm sứ/pha lê).',
      'Bộ phận Khiếu nại sẽ giải quyết bồi hoàn tài chính cho người bán trong vòng tối đa 7 ngày làm việc kể từ lúc lập biên bản hiện trường.',
    ] },
  { icon: 'gavel', q: 'Hệ thống xử lý như thế nào nếu Người mua thắng cuộc không thanh toán phiên đấu giá?',
    intro: 'Để bảo đảm phẩm cách và quyền lợi danh dự của Người bán, Luna Cyana áp dụng chế tài nghiêm ngặt:',
    points: [
      'Người mua có thời hạn 48 giờ để hoàn tất thanh toán hóa đơn chốt phiên.',
      'Nếu quá hạn 48 giờ không thanh toán: tài khoản người mua sẽ bị khóa vĩnh viễn quyền tham gia đấu giá trên toàn hệ sinh thái và bị tịch thu 100% tiền đặt cọc trước phiên.',
      'Quyền lợi người bán: bạn sẽ được bồi thường trích từ tiền cọc phạt của người vi phạm, đồng thời được tái mở phiên đấu giá MIỄN PHÍ 100% hoặc quyền ưu tiên chuyển nhượng trực tiếp cho người trả giá cao thứ nhì (Underbidder).',
    ] },
  { icon: 'account_balance_wallet', q: 'Quy trình rút tiền doanh thu về tài khoản ngân hàng cá nhân diễn ra như thế nào?',
    intro: 'Quy trình tất toán dòng tiền tự động và linh hoạt:',
    points: [
      'Sau 7 ngày kể từ lúc người mua nhận hàng và không phát sinh khiếu nại chất lượng, tiền sẽ chuyển từ trạng thái Tạm giữ bảo chứng (Escrow) sang Số dư khả dụng trong Ví Người Bán.',
      'Người bán có thể đặt lệnh Rút Tiền Nhanh 24/7 về bất kỳ tài khoản ngân hàng nội địa nào đã xác thực liên kết.',
      'Hạn mức rút tiêu chuẩn: tối thiểu 200.000 ₫/lệnh, tối đa 500.000.000 ₫/ngày đối với tài khoản cá nhân thông thường. Giao dịch vượt hạn mức được Phòng Kế toán Concierge phê duyệt trong 2 giờ làm việc.',
    ] },
  { icon: 'lock', q: 'Cơ chế bảo quản và an ninh tại Luna Cyana Premium Vault bảo vệ bảo vật ra sao?',
    intro: 'Hệ thống kho bảo an Luna Cyana Premium Vault được kiến tạo theo tiêu chuẩn bảo tàng quốc tế:',
    points: [
      'Kiểm soát nhiệt độ chuẩn (20°C ± 1°C) và độ ẩm cân bằng (50% ± 5% RH) liên tục 24/7/365, chống oxy hóa kim loại quý và mối mọt tranh lụa, giấy dó cổ.',
      'Hệ thống an ninh sinh trắc học đa lớp, phòng cháy chữa cháy bằng khí trơ sạch chuyên dụng (FM-200), không sử dụng nước, bảo vệ an toàn 100% cho hiện vật.',
      'Được bảo chứng bởi hợp đồng bảo hiểm rủi ro toàn diện từ đơn vị bảo hiểm hàng đầu với hạn mức định giá tối đa cho từng lô ký gửi.',
    ] },
]
