import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { Breadcrumb } from '../../components/guest/LunaUi'
import { bidIncrementFor } from '../../utils/bidIncrement'

// Nội dung theo docs/Luna_Cyana_V0.8.md (Đặc tả v0.8, 21/11/2026), mục 6 và 7.

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`

/** BR-DEP-01: 10% giá khởi điểm, làm tròn lên bội số 10.000đ, tối thiểu 10.000đ, không vượt giá khởi điểm */
function depositFor(start: number) {
  return Math.min(start, Math.max(10_000, Math.ceil((start * 0.1) / 10_000) * 10_000))
}

const SECTIONS = [
  { id: 'pham-vi', title: 'Phạm vi áp dụng' },
  { id: 'tien-coc', title: 'Tiền cọc tham gia' },
  { id: 'buoc-gia', title: 'Đặt giá và bước giá' },
  { id: 'gia-han', title: 'Gia hạn phút chót' },
  { id: 'tu-dong-mua-ngay', title: 'Đấu giá tự động & Mua ngay' },
  { id: 'gia-san', title: 'Giá sàn bảo lưu (Reserve)' },
  { id: 'thanh-toan', title: 'Nghĩa vụ thanh toán 24 giờ' },
  { id: 'che-tai', title: 'Chế tài khi không thanh toán' },
  { id: 'huy-phien', title: 'Hủy phiên' },
  { id: 'nhan-hang', title: 'Nhận hàng & trả hàng' },
  { id: 'phi', title: 'Phí và hoa hồng' },
]

function Section({ id, no, title, children }: { id: string; no: number; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-28 rounded-luna border border-luna-line bg-luna-card p-6 sm:p-8">
      <h2 id={`${id}-h`} className="flex flex-wrap items-center gap-3 text-2xl font-bold text-luna-text">
        <span className="luna-num grid size-9 place-items-center rounded-luna-sm bg-luna-surface text-sm text-luna-primary">{String(no).padStart(2, '0')}</span>
        {title}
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

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-luna-sm border border-luna-line">
      <table className="w-full min-w-[420px] text-left text-sm">
        <thead className="bg-luna-surface text-xs uppercase tracking-wider text-luna-body">
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={`px-4 py-2.5 ${i > 0 ? 'text-right' : ''}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-luna-line">
          {rows.map((r, ri) => (
            <tr key={ri}>
              {r.map((c, ci) => (
                <td key={ci} className={`luna-num px-4 py-2.5 ${ci === 0 ? 'text-luna-text' : 'text-right'} ${ci === r.length - 1 && ci > 0 ? 'font-semibold text-luna-primary' : ''}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
              Quy chế áp dụng cho mọi phiên đấu giá trên sàn, gồm hàng ký gửi Online (người bán tự giữ hàng) và Premium (hàng lưu tại kho Luna Cyana). Mỗi phiên là {b('một lô hàng')}, do bộ phận
              đấu giá lập sau khi người bán đồng ý báo giá và trả phí ký gửi. Người mua không thấy phiên nháp, chờ duyệt hoặc bị từ chối.
            </p>
            <p>
              Khách chưa đăng nhập xem được chi tiết phiên, giá hiện tại và thời gian còn lại nhưng {b('không thấy danh sách lượt trả giá')}. Người đã đăng nhập thấy danh sách với tên ẩn danh. Người bán
              không được trả giá hay đặt cọc trên phiên của chính mình. Giá và thời gian cập nhật gần như tức thời, trễ tối đa 3 giây.
            </p>
          </Section>

          <Section id="tien-coc" no={2} title="Tiền cọc tham gia">
            <p>
              Tiền cọc bằng {b('10% giá khởi điểm')}, làm tròn lên bội số 10.000 đ. Giá khởi điểm tối thiểu là 100.000 đ. Cọc là một mức cố định cho cả phiên, không đổi theo số lần hay mức trả giá.
              Bạn khóa cọc một lần; phải có cọc mới được trả giá, bật đấu giá tự động hoặc Mua ngay.
            </p>
            <Table
              head={['Giá khởi điểm', 'Tiền cọc']}
              rows={[100_000, 5_000_000, 65_000_000, 1_200_000_000].map((s) => [vnd(s), vnd(depositFor(s))])}
            />
            <Callout icon="savings">Khi phiên kết thúc: cọc của người thắng được trừ vào tiền thanh toán; cọc của những người khác được hoàn 100%.</Callout>
          </Section>

          <Section id="buoc-gia" no={3} title="Đặt giá và bước giá">
            <p>
              Mỗi phiên có {b('một bước giá cố định')} do bộ phận đấu giá chọn khi lập phiên: 5%, 10%, 15% giá khởi điểm hoặc mức tùy chỉnh không thấp hơn 5%. Bước giá tính từ giá khởi điểm và không đổi
              trong suốt phiên; làm tròn lên bội số 1.000 đ nếu dưới 10.000 đ, ngược lại lên bội số 10.000 đ.
            </p>
            <p>Giá hợp lệ thấp nhất bằng {b('giá hiện tại cộng một bước giá')}. Bảng dưới là bước giá tối thiểu (5%):</p>
            <Table
              head={['Giá khởi điểm', 'Bước giá tối thiểu']}
              rows={[135_000, 190_000, 300_000, 1_500_000, 10_000_000].map((s) => [vnd(s), `+${vnd(bidIncrementFor(s))}`])}
            />
            <ul className="list-disc space-y-1 pl-5">
              <li>Người đang dẫn đầu không tự trả giá cao hơn chính mình.</li>
              <li>Trả giá thủ công chạm hoặc vượt giá Mua ngay không được nhận như lượt thường; hệ thống hỏi bạn có muốn Mua ngay ở giá đó không.</li>
              <li>Máy chủ xử lý các lượt trả giá lần lượt; hai yêu cầu cùng lúc thì người đến trước được ghi nhận trước.</li>
            </ul>
          </Section>

          <Section id="gia-han" no={4} title="Gia hạn phút chót">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                ['Khung kích hoạt', '10 phút cuối', 'Có lượt trả giá hợp lệ'],
                ['Thời gian cộng thêm', '+3 phút', 'Tính từ giờ kết thúc hiện tại'],
                ['Giới hạn', 'Không giới hạn', 'Lặp lại mỗi khi có lượt mới'],
              ].map(([k, v, n]) => (
                <div key={k} className="rounded-luna-sm border border-luna-line bg-luna-surface p-4 text-center">
                  <p className="text-xs uppercase tracking-wider text-luna-body">{k}</p>
                  <p className="mt-1 text-2xl font-bold text-luna-primary">{v}</p>
                  <p className="mt-1 text-xs text-luna-body">{n}</p>
                </div>
              ))}
            </div>
            <p>
              Ví dụ phiên kết thúc lúc 20:00, có lượt trả giá lúc 19:55 thì kéo tới 20:03; có lượt lúc 20:01 thì kéo tới 20:04. Lượt do đấu giá tự động đặt cũng được tính. Mua ngay không cộng thêm thời
              gian vì phiên đóng ngay.
            </p>
          </Section>

          <Section id="tu-dong-mua-ngay" no={5} title="Đấu giá tự động & Mua ngay">
            <h3 className="text-base font-bold text-luna-text">Đấu giá tự động</h3>
            <p>
              Bạn nhập {b('mức trần')}, từ giá hiện tại cộng một bước trở lên. Hệ thống chỉ đặt mức thấp nhất đủ để dẫn đầu (cao hơn đối thủ đúng một bước), không trả thẳng tới trần; mỗi khi có lượt khác,
              hệ thống tự nâng tới tối đa bằng trần. Trả giá thủ công và tự động chạy song song trong cùng một phiên.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Trần khác nhau: trần cao hơn dẫn đầu, ở mức trần thấp hơn cộng một bước. Trần bằng nhau: người đặt trước giữ ưu tiên theo giờ máy chủ.</li>
              <li>Trần được giữ bí mật với mọi người, kể cả người bán; chỉ được nâng lên, không hạ xuống; không vượt giá Mua ngay.</li>
              <li>Bạn tắt đấu giá tự động bất cứ lúc nào; các lượt đã đặt vẫn giữ hiệu lực và cọc vẫn khóa đến hết phiên.</li>
            </ul>
            <p>
              Ví dụ: bước giá 500.000 đ, giá hiện tại 12 triệu. A đặt trần 15 triệu: hệ thống trả cho A 12,5 triệu. B trả 13 triệu: A lên 13,5 triệu. B trả 14,5 triệu: A lên 15 triệu (hết trần). B trả
              15,5 triệu: B dẫn đầu.
            </p>
            <h3 className="text-base font-bold text-luna-text">Mua ngay</h3>
            <p>
              Phiên có giá Mua ngay (luôn cao hơn giá sàn bảo lưu) thì nút {b('Mua ngay')} hiện suốt phiên. Người đã khóa cọc bấm Mua ngay thì {b('phiên kết thúc ngay')}, người bấm thắng đúng giá Mua
              ngay và những người khác, kể cả người đang dẫn đầu, được hoàn cọc ngay. Hai người bấm cùng lúc thì người đến trước thắng, người sau nhận thông báo phiên đã kết thúc.
            </p>
          </Section>

          <Section id="gia-san" no={6} title="Giá sàn bảo lưu (Reserve)">
            <p>
              Mọi phiên đều có giá sàn bảo lưu, không công khai, do bộ phận đấu giá đề xuất và người bán đồng ý khi nhận báo giá. Nếu phiên kết thúc với giá cao nhất {b('chưa đạt giá sàn bảo lưu')}, phiên
              không có người thắng, toàn bộ tiền cọc được hoàn lại và không phát sinh hoa hồng.
            </p>
            <p>
              Sau đó bộ phận đấu giá hỏi người bán có muốn tái đấu giá không. Tái đấu giá lần đầu được miễn phí ký gửi; không muốn thì được hoàn phí ký gửi (chỉ một lần). Từ lần tái đấu giá thứ hai, phí
              tính như bình thường.
            </p>
          </Section>

          <Section id="thanh-toan" no={7} title="Nghĩa vụ thanh toán 24 giờ">
            <div className="flex flex-col items-start gap-4 rounded-luna-sm border border-luna-primary/30 bg-luna-surface p-5 sm:flex-row sm:items-center">
              <p className="luna-num text-4xl font-bold text-luna-primary">24:00:00</p>
              <p>Người thắng (kể cả người bấm Mua ngay) phải thanh toán phần còn lại, tức giá thắng trừ tiền cọc, cộng phí giao hàng, trong {b('24 giờ')} kể từ khi phiên kết thúc.</p>
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>Thanh toán bằng ví hoặc VNPAY; tiền chỉ được ghi nhận khi cổng thanh toán xác nhận.</li>
              <li>Lô thắng tự vào Giỏ lô đấu giá kèm đồng hồ đếm ngược hạn thanh toán.</li>
              <li>Nếu lỗi do VNPAY, cổng thanh toán hoặc hệ thống, nhân viên xác minh trước; không tự động tịch thu cọc hay trừ điểm.</li>
            </ul>
          </Section>

          <Section id="che-tai" no={8} title="Chế tài khi không thanh toán">
            <Callout icon="gavel" tone="coral">
              Quá 24 giờ mà chưa thanh toán đủ vì lỗi cá nhân: {b('tịch thu 100% tiền cọc')} (70% cho người bán, 30% cho nền tảng), trừ {b('20 điểm uy tín')} và đóng giao dịch.
            </Callout>
            <p>
              Lô {b('không')} được chuyển cho người trả giá cao thứ hai. Người bán được hỏi có muốn tái đấu giá miễn phí một lần không, theo cùng quy tắc ở mục Giá sàn bảo lưu.
            </p>
          </Section>

          <Section id="huy-phien" no={9} title="Hủy phiên">
            <Table
              head={['Giá sàn bảo lưu của phiên', 'Ai quyết định hủy']}
              rows={[
                ['Dưới 50 triệu đ', 'Bộ phận đấu giá, kèm lý do và bằng chứng'],
                ['Từ 50 triệu đ trở lên', 'Bộ phận đấu giá gửi Admin duyệt'],
              ]}
            />
            <p>
              Phiên đã có lượt trả giá mà bị hủy thì hoàn 100% cọc, không phạt ai. Nhân viên không tạm dừng, đình chỉ phiên, rút lượt trả giá hay đình chỉ người tham gia, và không sửa lịch sử trả giá
              hay người thắng.
            </p>
          </Section>

          <Section id="nhan-hang" no={10} title="Nhận hàng & trả hàng">
            <p>
              Phiên Online do người bán gửi hàng qua GHN sau khi người thắng thanh toán đủ; phiên Premium được xuất từ kho Luna Cyana. Vận đơn khai giá bằng giá trị đơn hàng.
            </p>
            <p>
              Người mua được yêu cầu trả hàng trong {b('7 ngày')} kể từ khi giao thành công, với lý do sai mô tả, hàng lỗi, thiếu hoặc hư khi vận chuyển; hàng đấu giá chỉ trả nguyên cả lô. Bộ phận hỗ trợ
              xem bằng chứng (ảnh, video mở hộp) và quyết định. Yêu cầu được chấp nhận thì người mua có 7 ngày gửi hàng về; người bán chịu phí gửi trả. Tiền chỉ được giải ngân cho người bán sau khi hết
              7 ngày mà không có yêu cầu trả hàng đang xử lý.
            </p>
          </Section>

          <Section id="phi" no={11} title="Phí và hoa hồng">
            <ul className="divide-y divide-luna-line rounded-luna-sm border border-luna-line">
              {[
                ['Tiền cọc tham gia', 'Hoàn 100% nếu không thắng; trừ vào tiền thanh toán nếu thắng'],
                ['Phí giao hàng (người mua)', 'Theo báo giá GHN tại thời điểm thanh toán, đã gồm phí bảo hiểm'],
                ['Phí ký gửi Online (người bán)', '99.000 / 199.000 / 299.000 đ theo giá trị thị trường dưới 5 triệu, 5 đến dưới 20 triệu, từ 20 triệu'],
                ['Phí ký gửi Premium (người bán)', '299.000 / 499.000 / 999.000 đ theo cùng ba bậc; trả trước khi lên lịch phiên'],
                ['Hoa hồng (người bán)', '6% giá chốt hoặc giá Mua ngay; hoàn 100% nếu người mua trả hàng thành công'],
              ].map(([k, v]) => (
                <li key={k} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:justify-between sm:gap-6">
                  <span className="font-semibold text-luna-text">{k}</span>
                  <span className="sm:text-right">{v}</span>
                </li>
              ))}
            </ul>
            <p>Các mức phí đã gồm thuế (nếu có); Luna Cyana chưa tách VAT và chưa xuất hóa đơn trong giai đoạn này.</p>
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
