import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { LegalDocument } from '../../components/legal/LegalDocument'
import { parseLegal } from '../../components/legal/parseLegal'
import { PRIVACY_MD, PRIVACY_UPDATED } from '../../content/legal/privacy'
import { TERMS_MD, TERMS_UPDATED } from '../../content/legal/terms'
import { LEGAL_PATHS } from '../../utils/legalPaths'

const DOCS = {
  terms: { title: 'Điều khoản sử dụng', md: TERMS_MD, updated: TERMS_UPDATED, icon: 'gavel' },
  privacy: { title: 'Chính sách bảo mật', md: PRIVACY_MD, updated: PRIVACY_UPDATED, icon: 'shield_lock' },
} as const

/**
 * Điều khoản sử dụng (/dieu-khoan-su-dung) và Chính sách bảo mật (/chinh-sach-bao-mat). Mở được khi chưa đăng nhập;
 * các liên kết trong ứng dụng mở trang này ở tab mới để người dùng không mất trang đang làm.
 */
export function LegalPage({ doc }: { doc: keyof typeof DOCS }) {
  const d = DOCS[doc]
  const blocks = useMemo(() => parseLegal(d.md), [d.md])
  const toc = blocks.filter((b) => b.kind === 'h2')
  const other = doc === 'terms' ? { to: LEGAL_PATHS.privacy, label: DOCS.privacy.title } : { to: LEGAL_PATHS.terms, label: DOCS.terms.title }

  return (
    <LunaLayout title={d.title}>
      <section className="mx-auto grid max-w-6xl gap-8 px-6 py-10 lg:grid-cols-[16rem_minmax(0,1fr)] lg:px-12">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">Mục lục</p>
          <nav aria-label="Mục lục" className="mt-3 flex flex-col gap-1 border-l border-luna-line">
            {toc.map((h) => h.kind === 'h2' && (
              <a key={h.id} href={`#${h.id}`} className="-ml-px border-l-2 border-transparent py-1 pl-3 text-sm text-luna-body hover:border-luna-primary hover:text-luna-text">
                {h.text}
              </a>
            ))}
          </nav>
          <Link to={other.to} className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-luna-primary hover:underline">
            <Icon name="description" className="text-base" />Xem {other.label}
          </Link>
        </aside>
        <article className="min-w-0 rounded-luna border border-luna-line bg-luna-card/70 p-6 sm:p-10">
          <header className="mb-8 flex flex-col gap-2 border-b border-luna-line pb-6">
            <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">
              <Icon name={d.icon} className="text-base" />Luna Cyana
            </span>
            <h1 className="luna-moonlight font-serif text-3xl font-bold sm:text-4xl">{d.title}</h1>
            <p className="text-sm text-luna-muted">Cập nhật ngày {d.updated}</p>
          </header>
          <LegalDocument blocks={blocks} />
        </article>
      </section>
    </LunaLayout>
  )
}
