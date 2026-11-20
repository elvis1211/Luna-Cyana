import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { LunaAccordion } from '../../components/guest/LunaInfoSections'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { LunaSection, PageHero, SectionHeading } from '../../components/guest/LunaUi'
import { BUYER_FAQ, BUYER_STAGES, REPUTATION_ROWS, SELLER_FAQ, SELLER_FEES, SELLER_STAGES } from './guideData'
import type { GuideStage } from './guideData'

type Audience = 'buyer' | 'seller'

/** So khớp không dấu, không phân biệt hoa thường — để ô tìm kiếm gõ "dat coc" vẫn ra "đặt cọc". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

function StageCard({ stage }: { stage: GuideStage }) {
  return (
    <article className="relative flex flex-col overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/60 shadow-xl">
      <div className="h-1 w-full bg-linear-to-r from-transparent via-luna-primary/70 to-transparent" aria-hidden="true" />
      <div className="flex flex-col gap-2 border-b border-luna-line/60 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">{stage.stage}</span>
            <h3 className="mt-1 text-2xl font-bold text-luna-text">{stage.title}</h3>
          </div>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 text-luna-primary">
            <Icon name={stage.icon} className="text-2xl" />
          </span>
        </div>
        <p className="text-sm text-luna-body">{stage.desc}</p>
        {stage.note && <span className="w-fit rounded-full border border-luna-line bg-luna-elevated px-3 py-1 text-[11px] text-luna-primary">{stage.note}</span>}
      </div>
      <ol className="relative flex flex-1 flex-col gap-5 p-6">
        <span className="absolute bottom-8 left-[2.4rem] top-8 w-px bg-luna-line" aria-hidden="true" />
        {stage.steps.map((s) => (
          <li key={s.no} className="relative flex gap-4">
            <span className="luna-num relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full border border-luna-primary/60 bg-luna-elevated text-xs font-semibold text-luna-primary">
              {s.no}
            </span>
            <div className="flex flex-col gap-1">
              <h4 className="flex flex-wrap items-center gap-2 text-base font-bold text-luna-text">
                {s.title}
                {s.badge && <span className="rounded-full bg-luna-primary/15 px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-wider text-luna-primary">{s.badge}</span>}
              </h4>
              <p className="text-xs leading-relaxed text-luna-body sm:text-sm">{s.body}</p>
              {s.chip && (
                <span className="mt-1 flex w-fit items-center gap-1 text-[11px] text-luna-primary">
                  <Icon name={s.chip.icon} className="text-sm" />{s.chip.label}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
      {stage.footer && (
        <div className="flex items-center gap-2 border-t border-luna-line/60 bg-luna-card/60 px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-luna-primary">
          <Icon name={stage.footer.icon} className="text-base" />{stage.footer.label}
        </div>
      )}
    </article>
  )
}

function ConciergeBanner({ title, text, cta }: { title: string; text: string; cta?: { to: string; label: string } }) {
  return (
    <div className="flex flex-col items-start justify-between gap-4 rounded-luna border border-luna-line bg-luna-elevated/70 p-6 sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full border border-luna-primary/40 bg-luna-elevated text-luna-primary">
          <Icon name="support_agent" className="text-2xl" />
        </span>
        <div>
          <h4 className="text-lg font-bold text-luna-text">{title}</h4>
          <p className="text-sm text-luna-body">{text}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <a href="tel:+842888999999" className="inline-flex items-center gap-2 rounded-full bg-luna-primary px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-on-primary transition-colors hover:bg-luna-primary-hover">
          <Icon name="call" className="text-base" /> Liên hệ chuyên viên
        </a>
        {cta && (
          <Link to={cta.to} className="inline-flex items-center gap-2 rounded-full border border-luna-primary/40 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-primary transition-colors hover:bg-luna-elevated">
            {cta.label} <Icon name="north_east" className="text-base" />
          </Link>
        )}
      </div>
    </div>
  )
}

export function GuidePage({ audience }: { audience: Audience }) {
  const buyer = audience === 'buyer'
  const [query, setQuery] = useState('')
  const [applied, setApplied] = useState('')

  const faqItems = useMemo(
    () =>
      buyer
        ? BUYER_FAQ.map((f) => ({ q: f.q, a: f.a, text: `${f.q} ${f.a}` }))
        : SELLER_FAQ.map((f) => ({
            q: f.q,
            icon: f.icon,
            text: `${f.q} ${f.intro} ${f.points.join(' ')}`,
            a: (
              <>
                <p>{f.intro}</p>
                <ul className="mt-2 list-disc space-y-1.5 pl-5">
                  {f.points.map((p) => <li key={p}>{p}</li>)}
                </ul>
              </>
            ),
          })),
    [buyer],
  )
  const shown = applied ? faqItems.filter((f) => fold(f.text).includes(fold(applied))) : faqItems

  function onSearch(e: FormEvent) {
    e.preventDefault()
    setApplied(query.trim())
    document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const tabCls = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
      isActive ? 'bg-luna-primary text-luna-on-primary shadow-[0_0_16px_rgb(116_220_229/0.35)]' : 'text-luna-body hover:text-luna-primary'
    }`

  return (
    <LunaLayout title={buyer ? 'Hướng dẫn người mua' : 'Hướng dẫn người bán'}>
      <PageHero
        eyebrow="Trung tâm trợ giúp"
        title={<>HƯỚNG DẪN <span className="italic">{buyer ? 'KHÁCH HÀNG' : 'NGƯỜI BÁN'}</span></>}
        desc={
          buyer
            ? 'Cẩm nang toàn diện dành cho khách hàng tham gia mua sắm và đấu giá tác phẩm xa xỉ trên sàn giao dịch Luna Cyana.'
            : 'Cẩm nang chuẩn hóa dành riêng cho Chủ sở hữu & Nhà sưu tầm niêm yết hiện vật, quản lý kho ký gửi và vận hành phiên đấu giá tại Luna Cyana.'
        }
      >
        <form role="search" onSubmit={onSearch} className="relative mt-2 w-full max-w-2xl">
          <label htmlFor="guide-search" className="sr-only">Tìm trong câu hỏi thường gặp</label>
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-luna-input-ink/60" />
          <input
            id="guide-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              if (!e.target.value) setApplied('')
            }}
            placeholder="Tìm câu hỏi, quy chế hoặc hướng dẫn thao tác…"
            className="w-full rounded-luna border border-luna-line bg-luna-input py-3.5 pl-12 pr-32 text-sm text-luna-input-ink placeholder:text-luna-input-ink/50 focus:border-luna-primary focus:outline-none"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-[0.25rem] border border-luna-input-ink/20 px-2 py-1 text-[10px] uppercase tracking-wider text-luna-input-ink/60 sm:block">
            Nhấn Enter để tìm
          </span>
        </form>
        <nav aria-label="Đối tượng hướng dẫn" className="mt-2 flex gap-1 rounded-full border border-luna-line bg-luna-card/80 p-1">
          <NavLink to="/huong-dan" end className={tabCls}><Icon name="shopping_bag" className="text-base" />Dành cho người mua</NavLink>
          <NavLink to="/huong-dan/nguoi-ban" className={tabCls}><Icon name="storefront" className="text-base" />Dành cho người bán</NavLink>
        </nav>
      </PageHero>

      {/* Các giai đoạn */}
      <LunaSection>
        {buyer && (
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <SectionHeading eyebrow="Quy trình chuẩn hóa" title="Ba bước trải nghiệm bảo chứng" />
            <p className="max-w-md text-sm text-luna-body">
              Mọi phiên chuyển giao bảo vật tại Luna Cyana đều vận hành dưới quy chế giám sát độc lập, đảm bảo an ninh dòng tiền 100%.
            </p>
          </div>
        )}
        <div className={`grid grid-cols-1 gap-6 ${buyer ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
          {(buyer ? BUYER_STAGES : SELLER_STAGES).map((s) => <StageCard key={s.title} stage={s} />)}
        </div>
      </LunaSection>

      {buyer ? (
        <LunaSection id="diem-uy-tin" tone="abyss">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <SectionHeading eyebrowIcon="workspace_premium" eyebrow="Thước đo danh dự hội viên" title="CƠ CHẾ ĐIỂM UY TÍN HỘI VIÊN"
              desc="Điểm uy tín phản ánh lịch sử cam kết, quyền ưu tiên cấp búa đấu giá các bảo vật triệu đô và điều kiện duy trì tư cách thành viên VIP trên Luna Cyana Marketplace." />
            <span className="flex w-fit items-center gap-2 rounded-full border border-luna-line bg-luna-card px-4 py-1.5 text-xs text-luna-body">
              <span className="size-2 rounded-full bg-luna-primary" aria-hidden="true" /> Chuẩn mực giám sát thời gian thực
            </span>
          </div>
          <div className="overflow-x-auto rounded-luna border border-luna-line">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-luna-elevated text-[11px] uppercase tracking-wider text-luna-body">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Hành vi & hoạt động</th>
                  <th scope="col" className="px-5 py-3 text-center font-semibold">Tác động điểm</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Diễn giải chính sách chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-luna-line/60 bg-luna-card/60">
                {REPUTATION_ROWS.map((r) => (
                  <tr key={r.action}>
                    <th scope="row" className="px-5 py-4 font-semibold text-luna-text">
                      <span className="flex items-center gap-2"><Icon name={r.icon} className="text-lg text-luna-primary" />{r.action}</span>
                    </th>
                    <td className="px-5 py-4 text-center">
                      <span className={`luna-num inline-block min-w-20 rounded-luna-sm px-3 py-1.5 text-sm font-bold ${r.tone === 'good' ? 'bg-luna-teal/30 text-luna-primary' : 'bg-luna-danger-fill text-luna-danger'}`}>
                        {r.points}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-xs leading-relaxed text-luna-body sm:text-sm">{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LunaSection>
      ) : (
        <LunaSection id="bieu-phi" tone="abyss">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <SectionHeading eyebrowIcon="receipt_long" eyebrow="Biểu phí minh bạch & quyền lợi đặc quyền" title="Phí Dành Cho Người Bán"
              desc="Không phí ẩn. Chỉ phát sinh hoa hồng khi giao dịch thành công hoặc khi phiên vượt qua giá sàn mong muốn." />
            <span className="w-fit rounded-luna-sm border border-luna-line bg-luna-card px-4 py-2 text-xs text-luna-body">
              Đơn vị thanh toán: <strong className="text-luna-primary">VNĐ (₫) & Escrow Vault</strong>
            </span>
          </div>
          <div className="overflow-x-auto rounded-luna border border-luna-line">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead className="bg-luna-elevated text-[11px] uppercase tracking-wider text-luna-body">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Hạng mục dịch vụ</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Định mức phí</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Điều kiện áp dụng</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Thời điểm thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-luna-line/60 bg-luna-card/60">
                {SELLER_FEES.map((f) => (
                  <tr key={f.name}>
                    <th scope="row" className="px-5 py-4">
                      <span className="flex items-start gap-2">
                        <Icon name={f.icon} className="mt-0.5 text-lg text-luna-primary" />
                        <span>
                          <span className="block font-semibold text-luna-text">{f.name}</span>
                          <span className="block text-xs font-normal text-luna-body">{f.sub}</span>
                        </span>
                      </span>
                    </th>
                    <td className="px-5 py-4">
                      <span className="luna-num block font-bold text-luna-primary">{f.rate}</span>
                      {f.rateNote && <span className="text-[11px] uppercase tracking-wider text-luna-body">{f.rateNote}</span>}
                    </td>
                    <td className="px-5 py-4 text-xs leading-relaxed text-luna-body sm:text-sm">{f.when}</td>
                    <td className="px-5 py-4 text-xs text-luna-text">{f.at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col items-start justify-between gap-3 rounded-luna border border-luna-primary/30 bg-luna-primary/5 p-5 sm:flex-row sm:items-center">
            <p className="flex items-start gap-3 text-sm text-luna-text">
              <Icon name="verified_user" className="text-2xl text-luna-primary" />
              Mọi khoản thanh toán của người mua được phong tỏa an toàn trong Escrow Vault của Luna Cyana, bảo đảm quyền lợi dòng tiền thanh khoản 100% cho người bán hợp pháp.
            </p>
          </div>
        </LunaSection>
      )}

      {/* FAQ */}
      <section id="faq" className="w-full scroll-mt-20 bg-luna-surface px-6 py-16 lg:px-12">
        <div className="mx-auto flex max-w-4xl flex-col gap-8">
          <SectionHeading
            center
            eyebrow={buyer ? 'Giải đáp minh bạch' : 'Giải đáp thắc mắc'}
            title={buyer ? 'Câu hỏi thường gặp của người mua' : 'Câu Hỏi Thường Gặp Của Người Bán'}
            desc={
              buyer
                ? 'Các câu hỏi then chốt liên quan đến bảo chứng pháp lý, tiền cọc và quyền khiếu nại hiện vật trên Luna Cyana.'
                : 'Các câu hỏi then chốt về trách nhiệm pháp lý, điều phối vận tải GHN và chính sách bảo an kho lưu ký vật phẩm.'
            }
          />
          {applied && (
            <p className="text-center text-sm text-luna-body" role="status">
              {shown.length} kết quả cho “<span className="text-luna-primary">{applied}</span>” ·{' '}
              <button type="button" onClick={() => { setApplied(''); setQuery('') }} className="text-luna-primary underline">Xoá tìm kiếm</button>
            </p>
          )}
          {shown.length > 0 ? (
            <LunaAccordion key={`${audience}-${applied}`} idPrefix={`${audience}-faq`} items={shown} numbered={buyer} defaultOpen={0} />
          ) : (
            <p className="rounded-luna border border-dashed border-luna-line p-8 text-center text-sm text-luna-body">
              Không tìm thấy câu hỏi phù hợp. Hãy thử từ khoá khác hoặc liên hệ Concierge.
            </p>
          )}
          {buyer ? (
            <ConciergeBanner title="Vẫn còn thắc mắc về giao dịch?" text="Đội ngũ Concierge chuyên trách luôn sẵn sàng trợ giúp tư vấn riêng biệt 24/7." />
          ) : (
            <ConciergeBanner
              title="Cần trợ giúp đặc quyền riêng biệt?"
              text="Chuyên viên Giám tuyển Cao cấp sẵn sàng tiếp nhận hiện vật tận nơi và định giá kín cho bộ sưu tập quý giá."
              cta={{ to: '/register', label: 'Đăng ký ký gửi ngay' }}
            />
          )}
        </div>
      </section>
    </LunaLayout>
  )
}
