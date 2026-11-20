import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { Breadcrumb } from '../../components/guest/LunaUi'

// Nội dung bám theo docs/business-rules.md. Số liệu "Đã chốt" lấy nguyên văn quy tắc;
// mục nào còn "Đề xuất" được gắn nhãn để người đọc biết chưa phải quy định chính thức.

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`

/** BR-DEP-01: 10% giá khởi điểm, làm tròn lên 10.000đ, tối thiểu 10.000đ, không vượt giá khởi điểm */
function depositFor(start: number) {
  return Math.min(start, Math.max(10_000, Math.ceil((start * 0.1) / 10_000) * 10_000))
}

/** BR-BID-07: 5% giá hiện tại, làm tròn còn 1 chữ số có nghĩa (chữ số thứ hai ≥ 5 thì làm tròn lên), tối thiểu 10.000đ */
function incrementFor(current: number) {
  const raw = current * 0.05
  if (raw <= 0) return 10_000
  const mag = 10 ** Math.floor(Math.log10(raw))
  const first = Math.floor(raw / mag)
  const second = Math.floor((raw / mag) * 10) % 10
  return Math.max(10_000, (second >= 5 ? first + 1 : first) * mag)
}

const SECTIONS = [
  { id: 'pham-vi', title: 'Phạm vi áp dụng' },
  { id: 'tien-coc', title: 'Tiền cọc tham gia' },
  { id: 'buoc-gia', title: 'Đặt giá và bước giá' },
  { id: 'gia-han', title: 'Gia hạn phút chót' },
  { id: 'tu-dong-mua-ngay', title: 'Đấu giá tự động & Mua ngay' },
  { id: 'gia-san', title: 'Giá sàn (Reserve)' },
  { id: 'thanh-toan', title: 'Nghĩa vụ thanh toán 24 giờ' },
  { id: 'che-tai', title: 'Chế tài khi không thanh toán' },
  { id: 'nhan-hang', title: 'Nhận hàng & khiếu nại' },
  { id: 'phi', title: 'Phí và thuế' },
]

function Draft() {
  return (
    <span title="Quy định đang hoàn thiện, có thể thay đổi" className="rounded-full border border-luna-warning/40 bg-luna-warning/10 px-2 py-0.5 text-[11px] font-semibold text-luna-warning">
      Đang hoàn thiện
    </span>
  )
}

function Section({ id, no, title, draft, children }: { id: string; no: number; title: string; draft?: boolean; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-28 rounded-luna border border-luna-line bg-luna-card p-6 sm:p-8">
      <h2 id={`${id}-h`} className="flex flex-wrap items-center gap-3 text-2xl font-bold text-luna-text">
        <span className="luna-num grid size-9 place-items-center rounded-luna-sm bg-luna-surface text-sm text-luna-primary">{String(no).padStart(2, '0')}</span>
        {title}
        {draft && <Draft />}
      </h2>
      <div className="mt-4 space-y-4 text-sm leading-7 text-luna-body">{children}</div>
    </section>
  )
}

function Callout({ icon, tone = 'cyan', children }: { icon: string; tone?: 'cyan' | 'coral'; children: ReactNode }) {
  return (
    <p className={`flex gap-3 rounded-luna-sm border p-4 text-sm leading-6 ${tone === 'coral' ? 'border-luna-danger/40 bg-luna-danger-fill/30 text-luna-text' : 'border-luna-primary/30 bg-luna-primary/5 text-luna-text'}`}>
      <Icon name={icon} className={`text-xl ${tone === 'coral' ? 'text-luna-danger' : 'text-luna-primary'}`} />
      <span>{children}</span>
    </p>
  )
}

const b = (t: ReactNode) => <b className="text-luna-text">{t}</b>

/** Quy chế đấu giá & điều khoản dịch vụ: tổng hợp quy tắc nghiệp vụ cho người mua và người bán. */
export function AuctionRulesPage() {
  const [active, setActive] = useState(SECTIONS[0].id)

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b2) => a.boundingClientRect.top - b2.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-120px 0px -60% 0px' },
    )
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id)
      if (el) obs.observe(el)
    })
    return () => obs.disconnect()
  }, [])

  const examples = [5_000_000, 85_000_000, 850_000_000]

  return (
    <LunaLayout title="Quy chế đấu giá">
      <section className="relative w-full overflow-hidden bg-luna-bg px-6 pb-10 pt-8 lg:px-12">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgb(116_220_229/0.14),transparent_60%)]" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-4">
          <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Quy chế đấu giá' }]} />
          <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-luna-primary">● Văn bản pháp lý & quy chế</span>
          <h1 className="luna-moonlight text-4xl font-bold sm:text-5xl">Quy chế đấu giá & điều khoản dịch vụ</h1>
          <p className="max-w-3xl text-sm leading-relaxed text-luna-body">
            Quy định về tiền cọc, đặt giá, gia hạn, thanh toán, chế tài và phí áp dụng cho mọi phiên đấu giá trên sàn. Người tham gia đặt giá được coi là đã đọc và đồng ý với quy chế này.
          </p>
          <p className="flex flex-wrap items-center gap-2 text-xs text-luna-body">
            Mục có nhãn <Draft /> là quy định đang hoàn thiện và có thể được điều chỉnh.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[16rem_minmax(0,1fr)] lg:px-12">
        <nav aria-label="Mục lục" className="h-fit rounded-luna border border-luna-line bg-luna-card p-4 lg:sticky lg:top-24">
          <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-luna-body">Mục lục</p>
          <ol className="flex flex-col gap-0.5">
            {SECTIONS.map((s, i) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  aria-current={active === s.id ? 'location' : undefined}
                  className={`flex gap-2 rounded-luna-sm px-2 py-2 text-sm transition-colors ${active === s.id ? 'bg-luna-primary/10 font-semibold text-luna-primary' : 'text-luna-body hover:text-luna-text'}`}
                >
                  <span className="luna-num w-5 shrink-0 text-xs">{String(i + 1).padStart(2, '0')}</span>
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => window.print()} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-luna-sm border border-luna-line px-3 py-2 text-xs font-semibold text-luna-text hover:border-luna-primary print:hidden">
            <Icon name="print" className="text-base" /> In / lưu PDF
          </button>
        </nav>

        <div className="flex min-w-0 flex-col gap-6">
          <Section id="pham-vi" no={1} title="Phạm vi áp dụng">
            <p>
              Quy chế áp dụng cho mọi phiên đấu giá công khai trên sàn, gồm phiên của hàng ký gửi Online (người bán tự giữ hàng) và ký gửi Premium (hàng lưu tại kho sàn). Mỗi phiên chỉ được mở
              sau khi bộ phận đấu giá duyệt; người mua không thấy phiên nháp, chờ duyệt hoặc bị từ chối.
            </p>
            <p>
              Trên phòng đấu giá, người tham gia được hiển thị dưới dạng {b('Paddle #…')}, không hiện tên thật. Người bán không được đặt giá hay đặt cọc trên phiên của chính mình.
            </p>
          </Section>

          <Section id="tien-coc" no={2} title="Tiền cọc tham gia">
            <p>
              Tiền cọc bằng {b('10% giá khởi điểm')}, làm tròn lên đến 10.000 đ, tối thiểu 10.000 đ và không vượt quá giá khởi điểm. Cọc được chuyển từ số dư khả dụng sang số dư bị giữ trong ví; phải
              có cọc mới được đặt giá hoặc bật đấu giá tự động. Đăng ký lại không trừ thêm tiền.
            </p>
            <div className="overflow-x-auto rounded-luna-sm border border-luna-line">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="bg-luna-surface text-xs uppercase tracking-wider text-luna-body">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">Giá khởi điểm</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Tiền cọc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-luna-line">
                  {[80_000, 5_000_000, 65_000_000, 1_200_000_000].map((s) => (
                    <tr key={s}>
                      <td className="luna-num px-4 py-2.5 text-luna-text">{vnd(s)}</td>
                      <td className="luna-num px-4 py-2.5 text-right font-semibold text-luna-primary">{vnd(depositFor(s))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Callout icon="savings">Khi phiên kết thúc: cọc của người thắng được giữ để trừ vào tiền thanh toán; cọc của những người khác được hoàn ngay về ví.</Callout>
          </Section>

          <Section id="buoc-gia" no={3} title="Đặt giá và bước giá">
            <p>
              Lượt đặt đầu tiên tối thiểu bằng giá khởi điểm. Các lượt sau tối thiểu bằng {b('giá cao nhất + bước giá')}. Bước giá bằng {b('5% giá hiện tại')}, làm tròn còn một chữ số có nghĩa (chữ số
              thứ hai từ 5 trở lên thì làm tròn lên), tối thiểu 10.000 đ; vì vậy bước giá tăng dần theo giá.
            </p>
            <div className="overflow-x-auto rounded-luna-sm border border-luna-line">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="bg-luna-surface text-xs uppercase tracking-wider text-luna-body">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">Giá hiện tại</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Bước giá</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Giá tối thiểu kế tiếp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-luna-line">
                  {examples.map((p) => (
                    <tr key={p}>
                      <td className="luna-num px-4 py-2.5 text-luna-text">{vnd(p)}</td>
                      <td className="luna-num px-4 py-2.5 text-right">+{vnd(incrementFor(p))}</td>
                      <td className="luna-num px-4 py-2.5 text-right font-semibold text-luna-primary">{vnd(p + incrementFor(p))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>Người đang dẫn đầu không tự đặt giá cao hơn chính mình.</li>
              <li>Mỗi lượt đặt phải xác nhận cam kết mua; giá cao gấp hơn 5 lần giá hiện tại phải xác nhận thêm một lần.</li>
              <li>Phòng đấu giá có nút đặt giá nhanh +10%, +13%, +15%, +17%, +20% để điền sẵn số tiền; người mua vẫn bấm xác nhận.</li>
              <li>Mỗi người tối đa 5 lượt đặt giá trong 10 giây.</li>
            </ul>
          </Section>

          <Section id="gia-han" no={4} title="Gia hạn phút chót">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                ['Khung kích hoạt', '5 phút cuối', 'Có lượt đặt giá hợp lệ'],
                ['Thời gian cộng thêm', '+5 phút', 'Tính từ giờ kết thúc hiện tại'],
                ['Giới hạn', 'Tối đa 7 lần', 'Hết lượt thì không gia hạn nữa'],
              ].map(([k, v, n]) => (
                <div key={k} className="rounded-luna-sm border border-luna-line bg-luna-surface p-4 text-center">
                  <p className="text-xs uppercase tracking-wider text-luna-body">{k}</p>
                  <p className="mt-1 text-2xl font-bold text-luna-primary">{v}</p>
                  <p className="mt-1 text-xs text-luna-body">{n}</p>
                </div>
              ))}
            </div>
            <p>Gia hạn được bật mặc định cho mọi phiên, giúp người mua có thời gian phản hồi và hạn chế việc đặt giá vào giây cuối.</p>
          </Section>

          <Section id="tu-dong-mua-ngay" no={5} title="Đấu giá tự động & Mua ngay">
            <h3 className="text-base font-bold text-luna-text">Đấu giá tự động</h3>
            <p>
              Bạn chỉ nhập {b('mức trần')}; hệ thống tự đặt giá thay bạn theo đúng bước giá cho đến khi chạm trần. Mỗi người có một cấu hình trên mỗi phiên. Hai người cùng bật thì trần cao hơn thắng;
              bằng trần thì người đăng ký trước thắng. Không theo nổi thì cấu hình dừng và bạn được báo để nâng trần.
            </p>
            <h3 className="text-base font-bold text-luna-text">Mua ngay</h3>
            <p>
              Phiên có giá Mua ngay thì người đã đặt cọc bấm được {b('Mua ngay')} khi giá hiện tại còn thấp hơn giá đó. Lượt bấm được ghi như một lượt đặt giá bằng đúng giá Mua ngay, và phiên{' '}
              {b('kết thúc 10 phút sau')} thời điểm bấm. Trong 10 phút này người khác vẫn đặt giá cao hơn được và phiên tiếp tục như bình thường; hết 10 phút mà không ai vượt thì người bấm Mua ngay thắng.
            </p>
          </Section>

          <Section id="gia-san" no={6} title="Giá sàn (Reserve)" draft>
            <p>
              Người bán có thể đặt giá sàn, không thấp hơn giá khởi điểm; giá sàn không công khai. Nếu phiên kết thúc với giá cao nhất {b('chưa đạt giá sàn')}, phiên không có người thắng và toàn bộ tiền
              cọc được hoàn lại.
            </p>
            <p>Người bán có lô không bán được có thể đăng ký đấu giá lại mà không trả lại phí ký gửi; bộ phận đấu giá xem xét và xếp lịch phiên mới.</p>
          </Section>

          <Section id="thanh-toan" no={7} title="Nghĩa vụ thanh toán 24 giờ">
            <div className="flex flex-col items-start gap-4 rounded-luna-sm border border-luna-primary/30 bg-luna-surface p-5 sm:flex-row sm:items-center">
              <p className="luna-num text-4xl font-bold text-luna-primary">24:00:00</p>
              <p>Người thắng phải thanh toán phần còn lại (giá búa trừ tiền cọc, cộng VAT và phí giao hàng) trong {b('24 giờ')} kể từ khi phiên kết thúc.</p>
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>Thanh toán bằng ví hoặc VNPAY; tiền chỉ được ghi nhận khi cổng thanh toán xác nhận.</li>
              <li>Lô thắng tự vào giỏ hàng kèm đồng hồ đếm ngược hạn thanh toán.</li>
              <li>Nếu cổng thanh toán gặp sự cố được bộ phận Tài chính xác minh, hạn thanh toán có thể được gia hạn và không áp chế tài.</li>
            </ul>
          </Section>

          <Section id="che-tai" no={8} title="Chế tài khi không thanh toán">
            <Callout icon="gavel" tone="coral">
              Quá hạn 24 giờ mà chưa thanh toán đủ: đơn bị huỷ, {b('toàn bộ tiền cọc bị tịch thu')} (không hoàn về ví), và lô được chuyển cho người có giá cao thứ hai.
            </Callout>
            <p>
              Người kế tiếp mua ở đúng giá cao nhất họ đã đặt và cũng có 24 giờ để thanh toán; nếu tiếp tục không thanh toán, lô được chuyển lần lượt cho người sau. Hết người hợp lệ thì phiên kết thúc
              không có người mua.
            </p>
            <p className="flex flex-wrap items-center gap-2">
              Tỷ lệ chia tiền cọc bị tịch thu giữa sàn và người bán: <Draft />
            </p>
          </Section>

          <Section id="nhan-hang" no={9} title="Nhận hàng & khiếu nại" draft>
            <p>
              Sau khi nhận hàng, người mua xác nhận đã nhận để hoàn tất đơn; nếu không phản hồi trong {b('7 ngày')} kể từ khi giao thành công, đơn được tự xác nhận. Tiền chỉ được giải ngân cho người bán
              sau khi đơn hoàn tất.
            </p>
            <p>
              Trong 7 ngày đó, người mua được gửi khiếu nại kèm minh chứng (ảnh, video mở hộp). Khi có khiếu nại, việc giải ngân tạm dừng cho đến khi bộ phận CSKH kết luận. Khiếu nại được chấp thuận thì
              người mua gửi hàng hoàn về kho qua GHN; kho kiểm định xong mới hoàn tiền.
            </p>
          </Section>

          <Section id="phi" no={10} title="Phí và thuế" draft>
            <ul className="divide-y divide-luna-line rounded-luna-sm border border-luna-line">
              {[
                ['Tiền cọc tham gia', 'Hoàn lại nếu không thắng; trừ vào tiền thanh toán nếu thắng'],
                ['Thuế VAT', '10% × (tạm tính − giảm giá), tính khi thanh toán'],
                ['Phí giao hàng', 'Theo báo giá GHN tại thời điểm thanh toán'],
                ['Phí dịch vụ ký gửi (người bán)', 'Theo biểu phí ký gửi đã được phê duyệt; trả trước khi lên lịch phiên'],
                ['Hoa hồng sàn (người bán)', 'Tỷ lệ đang chờ chốt; trừ vào số tiền giải ngân'],
              ].map(([k, v]) => (
                <li key={k} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:justify-between sm:gap-6">
                  <span className="font-semibold text-luna-text">{k}</span>
                  <span className="sm:text-right">{v}</span>
                </li>
              ))}
            </ul>
          </Section>

          <section className="flex flex-col items-start gap-3 rounded-luna border border-luna-line bg-luna-card p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-luna-body">Cần giải thích thêm về quy chế? Xem hướng dẫn chi tiết cho người mua và người bán.</p>
            <div className="flex gap-2">
              <Link to="/huong-dan" className="rounded-luna-sm border border-luna-line px-4 py-2 text-sm font-semibold text-luna-text hover:border-luna-primary">
                Hướng dẫn người mua
              </Link>
              <Link to="/huong-dan/nguoi-ban" className="rounded-luna-sm border border-luna-line px-4 py-2 text-sm font-semibold text-luna-text hover:border-luna-primary">
                Hướng dẫn người bán
              </Link>
            </div>
          </section>
        </div>
      </div>
    </LunaLayout>
  )
}
