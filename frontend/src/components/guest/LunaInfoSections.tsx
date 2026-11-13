import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { FAQS, FOOTER_COLUMNS, REASONS, STEPS } from './lunaHomeData'
import { LunaLogo, LunaSection, SectionHeading } from './LunaUi'

export function LunaReasons() {
  return (
    <LunaSection id="about" tone="abyss" className="[&>div]:gap-12">
      <SectionHeading
        center
        eyebrow="Uy tín & đẳng cấp"
        title="TRẢI NGHIỆM KHÁC BIỆT CÙNG LUNA CYANA"
        desc="Kết hợp tiêu chuẩn bảo chứng di sản thế giới cùng hệ sinh thái giao dịch số hóa bảo mật tối tân."
      />
      <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {REASONS.map((r) => (
          <li key={r.title} className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-low p-6 shadow-xl transition-colors hover:border-luna-cyan/60">
            <span className="flex size-12 items-center justify-center rounded-luna-sm border border-luna-cyan/40 bg-luna-cyan/10 text-luna-cyan">
              <Icon name={r.icon} className="text-[28px]" />
            </span>
            <h3 className="text-lg font-bold text-luna-ink">{r.title}</h3>
            <p className="text-xs leading-relaxed text-luna-mist sm:text-sm">{r.body}</p>
          </li>
        ))}
      </ul>
    </LunaSection>
  )
}

export function LunaSteps() {
  return (
    <LunaSection id="steps-guide">
      <SectionHeading
        center
        eyebrow="Quy trình chuẩn mực"
        title="THAM GIA LUNA CYANA CHỈ VỚI VÀI BƯỚC"
        desc="Trải nghiệm mua sắm và đấu giá cao cấp dễ dàng, nhanh chóng và an toàn tuyệt đối."
      />
      <ol className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s) => (
          <li key={s.no} className="flex flex-col items-center gap-3 rounded-luna border border-luna-line bg-luna-mid/60 p-6 text-center">
            <span
              aria-hidden="true"
              className={`luna-num flex size-14 items-center justify-center rounded-full text-xl font-semibold ${
                s.highlight
                  ? 'bg-luna-cyan text-luna-deep shadow-[0_0_16px_rgb(116_220_229/0.5)]'
                  : 'border border-luna-cyan bg-luna-high text-luna-cyan shadow-lg'
              }`}
            >
              {s.no}
            </span>
            <h3 className="text-base font-bold text-luna-ink">{s.title}</h3>
            <p className="text-xs leading-relaxed text-luna-mist">{s.body}</p>
            <span className="mt-2 rounded-full border border-luna-cyan/30 bg-luna-high px-2.5 py-1 text-[11px] text-luna-cyan">{s.chip}</span>
          </li>
        ))}
      </ol>
      <div className="pt-2 text-center">
        <Link
          to="/register"
          className="inline-flex items-center gap-2 rounded-full border border-luna-cyan/40 bg-luna-high px-8 py-3.5 text-xs font-bold uppercase tracking-wider text-luna-cyan transition-colors hover:bg-luna-cyan hover:text-luna-deep"
        >
          Đăng ký tham gia ngay
          <Icon name="arrow_forward" className="text-base" />
        </Link>
      </div>
    </LunaSection>
  )
}

/** Accordion một mục mở tại một thời điểm, như script gốc của thiết kế. Dùng chung cho FAQ các trang. */
export function LunaAccordion({
  idPrefix, items, numbered = true, defaultOpen = null,
}: {
  idPrefix: string
  items: { q: string; a: ReactNode; icon?: string }[]
  numbered?: boolean
  defaultOpen?: number | null
}) {
  const [open, setOpen] = useState<number | null>(defaultOpen)
  return (
    <div className="space-y-3">
      {items.map((f, i) => {
        const isOpen = open === i
        return (
          <div key={f.q} className="overflow-hidden rounded-luna-sm border border-luna-line bg-luna-low">
            <h3 className="text-sm font-semibold sm:text-base">
              <button
                type="button"
                id={`${idPrefix}-q-${i}`}
                aria-expanded={isOpen}
                aria-controls={`${idPrefix}-a-${i}`}
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-sans text-luna-ink transition-colors hover:text-luna-cyan"
              >
                <span className="flex items-center gap-3">
                  {f.icon && <Icon name={f.icon} className="shrink-0 text-xl text-luna-cyan" />}
                  <span>{numbered ? `${String(i + 1).padStart(2, '0')}. ` : ''}{f.q}</span>
                </span>
                <Icon name="expand_more" className={`shrink-0 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
              </button>
            </h3>
            <div
              id={`${idPrefix}-a-${i}`}
              role="region"
              aria-labelledby={`${idPrefix}-q-${i}`}
              hidden={!isOpen}
              className="border-t border-luna-line/40 px-5 pb-4 pt-3 text-xs leading-relaxed text-luna-mist sm:text-sm"
            >
              {f.a}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function LunaFaq() {
  return (
    <section id="faq" className="w-full scroll-mt-20 bg-luna-abyss px-6 py-16 lg:px-12">
      <div className="mx-auto flex max-w-4xl flex-col gap-8">
        <SectionHeading
          center
          eyebrow="Hỗ trợ thông tin"
          title="CÂU HỎI THƯỜNG GẶP"
          desc="Giải đáp nhanh các thắc mắc về mua sắm và quy chế đấu giá tại Luna Cyana."
        />
        <LunaAccordion idPrefix="faq" items={FAQS} />
      </div>
    </section>
  )
}

export function LunaFooter() {
  return (
    <footer className="w-full border-t border-luna-line/60 bg-luna-abyss px-6 pb-12 pt-16 text-luna-mist lg:px-12">
      <div className="mx-auto flex max-w-7xl flex-col gap-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-5">
          <div className="flex flex-col gap-4 lg:col-span-2">
            <LunaLogo withTagline />
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-luna-mist/80">
              Luna Cyana – Nơi những giá trị vượt thời gian được tỏa sáng.
            </p>
            <div className="mt-2 flex items-center gap-3">
              {[
                { icon: 'public', label: 'Website', href: '/' },
                { icon: 'mail', label: 'Email', href: 'mailto:support@lunacyana.vn' },
                { icon: 'call', label: 'Hotline', href: 'tel:18008899' },
              ].map((s) => (
                <a
                  key={s.icon}
                  href={s.href}
                  aria-label={s.label}
                  className="flex size-9 items-center justify-center rounded-full border border-luna-line bg-luna-low text-luna-mist transition-colors hover:border-luna-cyan hover:text-luna-cyan"
                >
                  <Icon name={s.icon} className="text-lg" />
                </a>
              ))}
            </div>
          </div>
          {FOOTER_COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title} className="flex flex-col gap-3">
              <h4 className="text-base font-semibold uppercase tracking-wider text-luna-ink">{col.title}</h4>
              <ul className="flex flex-col gap-2 text-xs sm:text-sm">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link to={l.href} className="transition-colors hover:text-luna-cyan">{l.label}</Link>
                  </li>
                ))}
                {col.title.startsWith('Hỗ trợ') && (
                  <li className="mt-1 flex flex-col gap-1 border-t border-luna-line/50 pt-2">
                    <span className="text-xs font-semibold text-luna-cyan">Hotline 24/7</span>
                    <a href="tel:18008899" className="luna-num text-sm font-bold text-luna-ink transition-colors hover:text-luna-cyan">+84 1800 8899</a>
                  </li>
                )}
              </ul>
            </nav>
          ))}
        </div>
        <div className="flex flex-col items-center justify-between gap-4 border-t border-luna-line/60 pt-8 text-xs text-luna-mist/60 sm:flex-row">
          <span>© 2026 LUNA CYANA. BẢN QUYỀN ĐƯỢC BẢO LƯU.</span>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <Link to="/huong-dan#faq" className="transition-colors hover:text-luna-mist">Điều khoản sử dụng</Link>
            <Link to="/huong-dan#faq" className="transition-colors hover:text-luna-mist">Chính sách bảo mật</Link>
            <Link to="/gioi-thieu#cam-ket" className="transition-colors hover:text-luna-mist">Tiêu chuẩn thẩm định</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
