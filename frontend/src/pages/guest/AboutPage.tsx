import { Link } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { CATEGORIES, heroMoon } from '../../components/guest/lunaHomeData'
import { LunaSection, SectionHeading } from '../../components/guest/LunaUi'

const CHANNELS = [
  {
    icon: 'sell', eyebrow: 'Phương thức 01', title: 'Bán trực tiếp (Fixed-Price)', badge: 'Niêm yết cố định',
    body: 'Người bán chủ động xác lập mức giá cố định minh bạch. Nền tảng hỗ trợ đồng bộ các giải pháp thanh toán linh hoạt qua cổng trực tuyến VNPAY hoặc nhận hàng thanh toán COD. Quy trình đóng gói và vận chuyển được bảo hộ toàn trình bởi đối tác chuyển phát chuyên nghiệp GHN Express.',
    points: ['Giá minh bạch', 'VNPAY / COD', 'GHN Express bảo hiểm'], pointIcon: 'check_circle',
  },
  {
    icon: 'gavel', eyebrow: 'Phương thức 02', title: 'Đấu giá Online (Online Auction)', badge: 'Người bán tự giữ',
    body: 'Người bán tự bảo quản hiện vật trong suốt chu kỳ. Đội ngũ giám sát của Luna Cyana thẩm định chi tiết hồ sơ hình ảnh, phân tích biên độ giá thị trường khả dĩ, thiết lập mức giá khởi điểm và điều phối phiên đấu giá thời gian thực với công nghệ bảo vệ chống bắn tỉa giá.',
    points: ['Kiểm duyệt hình ảnh', 'Định giá thị trường', 'Đấu giá trực tiếp'], pointIcon: 'check_circle',
  },
  {
    icon: 'lock', eyebrow: 'Cấp độ thượng hạng', title: 'Đấu giá Premium (Premium Vault)', badge: 'Kho ký gửi an ninh',
    body: 'Sản phẩm được vận chuyển lưu trữ bảo mật tại trung tâm Luna Cyana Vault. Hội đồng chuyên gia trực tiếp kiểm tra thực địa đa góc độ, chụp ảnh macro chuẩn bảo tàng và phát hành bản đánh giá tình trạng độc lập (Condition Report). Hiện vật sẵn sàng giao chuyển phát kèm bảo hiểm giá trị cao sau phiên gõ búa.',
    points: ['Lưu trữ Vault', 'Condition Report', 'Bảo hiểm vận chuyển tuyệt đối'], pointIcon: 'verified',
  },
]

const TEAMS = [
  { icon: 'fact_check', no: '01', tag: 'Phê chuẩn hồ sơ', title: 'Kiểm Duyệt Sản Phẩm',
    body: 'Duyệt nghiêm ngặt mọi hồ sơ sản phẩm mới đăng ký và từng lượt cập nhật mô tả, thông số kỹ thuật trước khi chính thức xuất hiện trên sàn niêm yết công khai.' },
  { icon: 'query_stats', no: '02', tag: 'Giám sát phiên', title: 'Điều Phối Đấu Giá',
    body: 'Nghiên cứu dữ liệu thị trường, thẩm định khoảng giá khả thi, đề xuất giá sàn/giá khởi điểm khoa học, lên lịch và giám sát phiên đấu giá thời gian thực.' },
  { icon: 'warehouse', no: '03', tag: 'An ninh hiện vật', title: 'Vận Hành Kho Vault',
    body: 'Trực tiếp tiếp nhận hàng Premium, kiểm đếm niêm phong chuyên dụng, lưu trữ trong két an toàn kiểm soát vi khí hậu, xuất kho giao người thắng và xử lý hàng hoàn trả.' },
  { icon: 'support_agent', no: '04', tag: 'Đồng hành thành viên', title: 'Concierge Dịch Vụ',
    body: 'Tiếp nhận phản ánh 24/7, hỗ trợ xác minh kỹ thuật tình trạng, điều phối quy trình đổi trả hàng chuẩn 7 ngày và hỗ trợ giải quyết thỏa đáng mọi vướng mắc phát sinh.' },
  { icon: 'account_balance', no: '05', tag: 'An toàn dòng tiền', title: 'Ký Quỹ Tài Chính (Escrow)',
    body: 'Quản trị quỹ ký quỹ bảo chứng Escrow độc lập, đối soát thanh toán VNPAY và COD thu hộ với nhà vận chuyển GHN, xử lý hoàn trả tiền cọc đấu giá tự động tức thì, đồng thời chỉ giải ngân thanh toán chuyển tiền cho người bán sau thời hạn 7 ngày bảo đảm.' },
]

const PLEDGES = [
  { icon: 'verified_user', title: 'Không Duyệt, Không Hiển Thị', tag: 'Thẩm tra 100% hồ sơ',
    body: 'Mọi sản phẩm bắt buộc phải vượt qua vòng xét duyệt dữ liệu hoặc thẩm định hiện vật mới được niêm yết công khai trên hệ thống. Tuyệt đối không có ngoại lệ.' },
  { icon: 'hourglass_top', title: 'Giữ Tiền 7 Ngày Bảo Chứng', tag: 'Bảo vệ dòng vốn người mua',
    body: 'Mọi khoản thanh toán được bảo lưu an toàn trong quỹ Escrow. Khi có bất kỳ khiếu nại nào được mở, hệ thống sẽ lập tức phong tỏa lệnh chuyển tiền cho đến khi vụ việc được giải quyết thỏa đáng.' },
  { icon: 'visibility', title: 'Phiên Đấu Giá Minh Bạch', tag: 'Cơ chế gia hạn 3 phút',
    body: 'Toàn bộ lịch sử đặt giá được công khai theo thời gian thực (ẩn danh thẻ bài người đấu để bảo vệ quyền riêng tư). Cơ chế tự động gia hạn 3 phút ngăn chặn mọi hành vi bắn tỉa giá phút chót.' },
  { icon: 'balance', title: 'Uy Tín Hai Chiều', tag: 'Hệ thống điểm uy tín',
    body: 'Cả người mua và người bán đều được áp dụng hệ thống thang điểm uy tín minh bạch. Tích điểm thưởng cho các giao dịch hoàn hảo và xử phạt nghiêm minh đối với mọi hành vi bỏ cọc hay chậm trễ.' },
]

export function AboutPage() {
  return (
    <LunaLayout title="Giới thiệu" padTop={false}>
      {/* Hero toàn khung: trăng trên biển */}
      <section className="relative flex min-h-[28rem] w-full items-center overflow-hidden bg-luna-bg px-6 pb-16 pt-36 lg:px-12">
        <div className="absolute inset-0" aria-hidden="true">
          <img src={heroMoon} alt="" className="size-full object-cover object-center" />
          <div className="absolute inset-0 bg-linear-to-t from-luna-surface via-luna-surface/60 to-luna-bg/70" />
        </div>
        <div className="relative mx-auto flex max-w-4xl flex-col items-center gap-4 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-luna-primary/30 bg-luna-elevated/70 px-4 py-1.5 backdrop-blur-md">
            <span className="size-1.5 rounded-full bg-luna-primary" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-luna-primary">Về chúng tôi</span>
          </span>
          <h1 className="luna-moonlight text-5xl font-bold tracking-tight sm:text-6xl lg:text-7xl">LUNA CYANA</h1>
          <p className="max-w-2xl text-base leading-relaxed text-luna-body sm:text-lg">
            Sàn giao dịch đa ngành hàng với hai kênh: bán trực tiếp và đấu giá theo thời gian thực dưới chuẩn mực thẩm định nghiêm cẩn.
          </p>
        </div>
      </section>

      {/* Một sàn, hai cách giao dịch */}
      <LunaSection>
        <SectionHeading eyebrow="Mô hình vận hành kép" title="MỘT SÀN, HAI CÁCH GIAO DỊCH" />
        <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="flex flex-col gap-5">
            <p className="text-base leading-relaxed text-luna-text">
              Không chỉ giới hạn ở cổ vật hay mỹ thuật truyền thống, Luna Cyana tái định nghĩa nền tảng giao dịch cao cấp với 15 danh mục chọn lọc — mở rộng từ những tạo tác thời gian, túi xách haute couture, trang sức tinh hoa đến các thiết bị công nghệ hiện đại và văn hóa sưu tầm đương đại.
            </p>
            <p className="text-sm leading-relaxed text-luna-body">
              Mỗi sản phẩm xuất hiện trên hệ sinh thái đều gắn liền với triết lý thẩm định minh bạch, tiêu chuẩn hóa dữ liệu mô tả và cơ chế bảo chứng toàn diện, triệt tiêu rủi ro sai lệch thông tin giữa người bán và người mua.
            </p>
            <figure className="rounded-luna-sm border-l-4 border-luna-primary bg-luna-card p-5">
              <blockquote className="font-luna-display text-lg italic leading-relaxed text-luna-text">
                “Tại Luna Cyana, mỗi giao dịch là một cam kết về tính chân thực và sự an tâm tuyệt đối của cộng đồng sở hữu tài sản giá trị.”
              </blockquote>
              <figcaption className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-luna-body">
                Ban Thẩm Định & Giám Tuyển Luna Cyana
              </figcaption>
            </figure>
            <dl className="grid grid-cols-2 gap-3">
              {[['Cơ chế quản lý', 'Escrow Vault 100%'], ['Thẩm tra lai lịch', 'Dữ liệu & Thực nghiệm']].map(([k, v]) => (
                <div key={k} className="rounded-luna-sm border border-luna-line bg-luna-card p-4">
                  <dt className="text-[11px] uppercase tracking-wider text-luna-body">{k}</dt>
                  <dd className="mt-1 font-luna-display text-lg text-luna-primary">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <ul className="flex flex-col gap-4">
            {CHANNELS.map((c) => (
              <li key={c.title} className="rounded-luna border border-luna-line bg-luna-elevated/60 p-6 shadow-xl transition-colors hover:border-luna-primary/50">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 text-luna-primary">
                      <Icon name={c.icon} className="text-2xl" />
                    </span>
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-luna-primary">{c.eyebrow}</span>
                      <h3 className="text-xl font-bold text-luna-text">{c.title}</h3>
                    </div>
                  </div>
                  <span className="rounded-full border border-luna-primary/40 px-3 py-1 text-[11px] font-semibold text-luna-primary">{c.badge}</span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-luna-body">{c.body}</p>
                <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-luna-text">
                  {c.points.map((p) => (
                    <li key={p} className="flex items-center gap-1.5"><Icon name={c.pointIcon} className="text-base text-luna-primary" />{p}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      </LunaSection>

      {/* Ai làm gì */}
      <LunaSection id="ai-lam-gi" tone="abyss">
        <SectionHeading
          center
          eyebrow="Quy trình chuẩn hóa"
          title="AI LÀM GÌ TẠI LUNA CYANA"
          desc="Đội ngũ vận hành liên phòng ban phối hợp nhịp nhàng, đảm bảo tính pháp lý, tính toàn vẹn của hiện vật và độ an toàn tài chính trong từng phiên giao dịch."
        />
        <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {TEAMS.map((t) => (
            <li key={t.no} className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-card p-6 shadow-xl transition-colors hover:border-luna-primary/50">
              <span className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 text-luna-primary">
                  <Icon name={t.icon} className="text-2xl" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">
                  <span className="luna-num text-luna-primary">{t.no}.</span> {t.tag}
                </span>
              </span>
              <h3 className="text-lg font-bold text-luna-text">{t.title}</h3>
              <p className="text-sm leading-relaxed text-luna-body">{t.body}</p>
            </li>
          ))}
        </ul>
      </LunaSection>

      {/* Cam kết */}
      <LunaSection id="cam-ket">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <SectionHeading eyebrow="Trụ cột niềm tin" title="CAM KẾT CỦA CHÚNG TÔI" />
          <p className="max-w-md text-sm text-luna-body">
            Bốn chuẩn mực bất khả xâm phạm được thiết lập nhằm xây dựng một sàn giao dịch công bằng, bảo mật và uy tín bền vững.
          </p>
        </div>
        <ol className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {PLEDGES.map((p, i) => (
            <li key={p.title} className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-elevated/60 p-6 shadow-xl transition-colors hover:border-luna-primary/50">
              <div className="flex items-center justify-between">
                <span className="luna-num text-3xl font-semibold text-luna-primary/40" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <Icon name={p.icon} className="text-2xl text-luna-primary" />
              </div>
              <h3 className="text-lg font-bold text-luna-text">{p.title}</h3>
              <p className="flex-1 text-sm leading-relaxed text-luna-body">{p.body}</p>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-luna-primary">{p.tag}</span>
            </li>
          ))}
        </ol>
      </LunaSection>

      {/* Dải đối tác */}
      <section aria-label="Hệ sinh thái hạ tầng" className="w-full border-y border-luna-line/60 bg-luna-bg px-6 py-6 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs">
          <span className="font-semibold uppercase tracking-wider text-luna-body">Hệ sinh thái hạ tầng:</span>
          {[['Thanh toán', 'VNPAY-QR'], ['Phương thức', 'Thu hộ COD toàn quốc'], ['Vận chuyển', 'GHN Express']].map(([k, v]) => (
            <span key={k} className="flex items-center gap-2 rounded-luna-sm border border-luna-line bg-luna-card px-4 py-2">
              <span className="uppercase tracking-wider text-luna-body">{k}:</span>
              <span className="font-bold text-luna-primary">{v}</span>
            </span>
          ))}
        </div>
      </section>

      {/* 15 ngành hàng + CTA */}
      <LunaSection tone="abyss">
        <div className="flex flex-col items-center gap-5 text-center">
          <span className="text-xs font-semibold uppercase tracking-[0.25em] text-luna-primary">Mạng lưới sản phẩm đa dạng</span>
          <h2 className="text-2xl font-bold text-luna-text sm:text-3xl">15 Ngành Hàng Giám Tuyển Cố Định</h2>
          <ul className="flex max-w-4xl flex-wrap justify-center gap-2">
            {CATEGORIES.map((c) => (
              <li key={c.name}>
                <Link to="/danh-muc" className="block rounded-full border border-luna-line bg-luna-card px-4 py-1.5 text-xs text-luna-body transition-colors hover:border-luna-primary hover:text-luna-primary">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/70 px-6 py-12 text-center shadow-2xl">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgb(116_220_229/0.18),transparent_65%)]" aria-hidden="true" />
          <div className="relative mx-auto flex max-w-3xl flex-col items-center gap-4">
            <span className="text-xs font-semibold uppercase tracking-[0.25em] text-luna-primary">Khởi đầu trải nghiệm mới</span>
            <h2 className="text-3xl font-bold text-luna-text sm:text-4xl">Khám Phá Sàn Giao Dịch & Đấu Giá Chuẩn Mực</h2>
            <p className="text-sm text-luna-body sm:text-base">
              Gia nhập nền tảng Luna Cyana ngay hôm nay để trực tiếp sở hữu các tạo tác độc bản qua những phiên đấu giá gay cấn hoặc lựa chọn mua sắm an tâm tức thì.
            </p>
            <div className="flex flex-wrap justify-center gap-4 pt-2">
              <Link to="/dau-gia" className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-luna-primary to-luna-teal px-7 py-3.5 text-sm font-bold uppercase tracking-widest text-luna-on-primary shadow-[0_0_24px_rgb(116_220_229/0.4)]">
                <Icon name="gavel" className="text-lg" /> Khám phá đấu giá
              </Link>
              <Link to="/mua-ngay" className="inline-flex items-center gap-2 rounded-full border border-luna-body/40 bg-luna-elevated/60 px-7 py-3.5 text-sm font-semibold uppercase tracking-widest text-luna-text transition-colors hover:border-luna-primary">
                <Icon name="shopping_bag" className="text-lg" /> Mua ngay
              </Link>
            </div>
          </div>
        </div>
      </LunaSection>
    </LunaLayout>
  )
}
