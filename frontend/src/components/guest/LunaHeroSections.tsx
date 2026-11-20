import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { formatCount } from '../../utils/format'
import type { AuctionTabCounts, Category } from '../../types/liveAuction'
import { TRENDING, categoryArt, heroMoon } from './lunaHomeData'
import type { Slice } from './useGuestHomeData'
import { LunaSection, SectionHeading, SliceState } from './LunaUi'
import { MoonSea } from './MoonSea'

/** Trang đấu giá công khai của khách (Luna Cyana) */
const AUCTIONS_PATH = '/dau-gia'

/** Hero toàn màn hình: trăng trên biển, tiêu đề ánh bạc, hai CTA và dải số liệu thật. */
export function LunaHero({ tabs, categories, children }: { tabs: Slice<AuctionTabCounts>; categories: Slice<Category[]>; children?: ReactNode }) {
  const n = (v: number | undefined) => (v == null ? '—' : formatCount(v))
  const stats = [
    { value: n(tabs.data?.live_now), label: 'Phiên đang diễn ra', tone: 'text-luna-primary' },
    { value: n(tabs.data?.upcoming), label: 'Phiên sắp mở', tone: 'text-luna-body' },
    { value: n(tabs.data?.ended), label: 'Phiên đã kết thúc', tone: 'text-luna-primary' },
    { value: n(categories.data?.length), label: 'Danh mục tinh hoa', tone: 'text-luna-text' },
  ]
  return (
    <section id="top" className="relative w-full overflow-hidden bg-luna-bg">
      <div className="absolute inset-0" aria-hidden="true">
        {/* Ảnh tĩnh làm nền dự phòng; canvas WebGL vẽ lại đúng khung ảnh này kèm sóng biển */}
        <img src={heroMoon} alt="" fetchPriority="high" className="size-full object-cover object-top brightness-75" />
        {/* Shader đã tự phủ tông teal + làm tối, ở đây chỉ còn làm mờ mép trên (dưới header) và mép dưới */}
        <MoonSea src={heroMoon} className="absolute inset-0 size-full" />
        <div className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-luna-bg/70 to-transparent" />
        {/* Phủ tối vùng trời + trăng (sau tiêu đề), nhạt dần trước khi tới mặt biển */}
        <div className="absolute inset-x-0 top-0 h-[62%] bg-linear-to-b from-luna-bg/40 via-luna-bg/30 to-transparent" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_32%_at_50%_34%,rgb(1_21_36/0.22),transparent)]" />
        {/* Mặt biển mờ dần xuống nền tối, kéo dài qua cả thanh tìm kiếm */}
        <div className="absolute inset-x-0 bottom-0 h-[26rem] bg-linear-to-t from-luna-surface via-luna-surface/75 to-transparent" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-[min(960px,100svh)] w-full max-w-7xl flex-col justify-between px-6 pb-16 pt-36 lg:px-12">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 pt-8 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-luna-primary/30 bg-luna-elevated/70 px-4 py-1.5 shadow-lg backdrop-blur-md">
            <span className="size-2 rounded-full bg-luna-primary motion-safe:animate-ping" aria-hidden="true" />
            <span className="text-xs font-medium uppercase tracking-[0.25em] text-luna-body">
              Nơi những giá trị vượt thời gian được tỏa sáng
            </span>
          </span>
          <h1 className="luna-moonlight max-w-4xl text-4xl font-bold tracking-tight drop-shadow-[0_4px_30px_rgb(116_220_229/0.3)] sm:text-6xl lg:text-7xl">
            KHÁM PHÁ NHỮNG GIÁ TRỊ VƯỢT THỜI GIAN
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-luna-text [text-shadow:0_1px_3px_rgb(1_21_36/0.9),0_2px_16px_rgb(1_21_36/0.8)] sm:text-lg">
            Từ những tuyệt phẩm độc bản đến các bộ sưu tập quý hiếm, khám phá thế giới mua sắm và đấu giá dành riêng cho bạn.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
            <a
              href="#featured-auctions"
              className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-luna-primary to-luna-teal px-8 py-4 text-sm font-bold uppercase tracking-widest text-luna-on-primary shadow-[0_0_24px_rgb(116_220_229/0.4)] transition-all hover:shadow-[0_0_36px_rgb(116_220_229/0.7)] motion-safe:hover:scale-105"
            >
              Khám phá đấu giá
              <Icon name="gavel" className="text-lg" />
            </a>
            <a
              href="#fixed-marketplace"
              className="inline-flex items-center gap-2 rounded-full border border-luna-body/40 bg-luna-elevated/60 px-8 py-4 text-sm font-semibold uppercase tracking-widest text-luna-text backdrop-blur-md transition-all hover:border-luna-primary hover:bg-luna-elevated hover:shadow-[0_0_24px_rgb(197_212_221/0.3)]"
            >
              Mua sắm ngay
              <Icon name="shopping_bag" className="text-lg" />
            </a>
          </div>
          <p className="pt-2 text-xs font-semibold uppercase tracking-[0.2em] text-luna-primary [text-shadow:0_1px_3px_rgb(1_21_36/0.95),0_2px_14px_rgb(1_21_36/0.85)] sm:text-sm">
            Đấu giá minh bạch – Sản phẩm độc đáo – Trải nghiệm cao cấp
          </p>
        </div>

        <dl
          aria-busy={tabs.loading || categories.loading}
          className="mt-40 grid w-full grid-cols-2 sm:mt-72 gap-6 rounded-luna border border-luna-line bg-luna-elevated/70 p-6 text-center shadow-2xl backdrop-blur-md md:grid-cols-4"
        >
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col-reverse items-center">
              <dt className="mt-1 text-xs uppercase tracking-wider text-luna-body">{s.label}</dt>
              <dd className={`luna-num text-3xl font-semibold tracking-tight sm:text-4xl ${s.tone}`}>{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {children && <div className="relative z-10">{children}</div>}
    </section>
  )
}

/** Thanh tìm kiếm đặt trong hero (nền trong suốt, nhìn xuyên xuống mặt biển). Kết quả mở ở trang Đấu giá, giữ từ khoá + danh mục trên URL. */
export function LunaSearchBar({ categories }: { categories: Slice<Category[]> }) {
  const navigate = useNavigate()
  const [category, setCategory] = useState('all')
  const [keyword, setKeyword] = useState('')
  const list = categories.data ?? []

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const q = new URLSearchParams()
    if (keyword.trim()) q.set('q', keyword.trim())
    if (category !== 'all') q.set('danh-muc', category)
    navigate(`${AUCTIONS_PATH}${q.size ? `?${q}` : ''}`)
  }

  return (
    <section className="w-full px-6 pb-14 pt-2 lg:px-12" aria-label="Tìm kiếm">
      <div className="mx-auto max-w-6xl">
        <form
          role="search"
          onSubmit={onSubmit}
          className="flex flex-col items-center gap-3 rounded-luna border border-luna-body/30 bg-luna-elevated/90 p-2.5 shadow-[0_16px_36px_rgb(1_21_36/0.7)] backdrop-blur-md sm:p-3.5 md:flex-row"
        >
          <div className="relative w-full shrink-0 md:w-60">
            <label htmlFor="luna-category" className="sr-only">Danh mục</label>
            <select
              id="luna-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full cursor-pointer appearance-none rounded-luna-sm border border-luna-line bg-luna-input px-4 py-3 text-sm text-luna-input-ink focus:border-luna-primary focus:outline-none focus:ring-2 focus:ring-luna-primary/40"
            >
              <option value="all">Tất cả danh mục{list.length ? ` (${list.length})` : ''}</option>
              {list.map((c) => (
                <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>
              ))}
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xl text-luna-input-ink/70" />
          </div>
          <div className="relative w-full flex-1">
            <label htmlFor="luna-keyword" className="sr-only">Từ khóa</label>
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-luna-input-ink/70" />
            <input
              id="luna-keyword"
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm kiếm sản phẩm, thương hiệu hoặc bộ sưu tập..."
              className="w-full rounded-luna-sm border border-luna-line bg-luna-input py-3 pl-11 pr-4 text-sm text-luna-input-ink placeholder:text-luna-input-ink/60 focus:border-luna-primary focus:outline-none focus:ring-2 focus:ring-luna-primary/40"
            />
          </div>
          <button
            type="submit"
            className="flex w-full shrink-0 items-center justify-center gap-2 rounded-luna-sm bg-luna-primary px-8 py-3 text-sm font-bold uppercase tracking-wider text-luna-on-primary shadow-md transition-colors hover:bg-luna-primary-hover md:w-auto"
          >
            <Icon name="search" className="text-lg" />
            Tìm kiếm
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="flex items-center gap-1 font-semibold text-luna-primary">
            <Icon name="trending_up" className="text-base" /> Xu hướng:
          </span>
          {TRENDING.map((t) => (
            <Link
              key={t}
              to={`${AUCTIONS_PATH}?q=${encodeURIComponent(t)}`}
              className="rounded-full border border-luna-line bg-luna-elevated px-3 py-1 text-luna-body transition-colors hover:bg-luna-elevated hover:text-luna-primary"
            >
              {t}
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Lưới danh mục từ GET /category/category_list (5 cột desktop, 3 tablet, 2 mobile); ảnh gắn theo tên. */
export function LunaCategories({ categories }: { categories: Slice<Category[]> }) {
  const grid = 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5'
  const list = categories.data ?? []
  return (
    <LunaSection id="all-categories" tone="abyss">
      <SectionHeading
        center
        eyebrow="Bộ lọc chuyên biệt"
        title="KHÁM PHÁ DANH MỤC"
        desc="Những bộ sưu tập đa dạng dành cho người yêu thích giá trị và sự độc đáo."
      />
      <SliceState
        loading={categories.loading}
        error={categories.error}
        empty={list.length === 0}
        emptyText="Chưa có danh mục nào."
        skeletons={10}
        skeletonCls="h-48 rounded-luna-sm"
        gridCls={grid}
      />
      {list.length > 0 && (
        <ul className={grid}>
          {list.map((c, i) => {
            const art = categoryArt(c.categoryName)
            return (
              <li key={c.categoryId}>
                <Link
                  to={`/danh-muc/${encodeURIComponent(c.categoryId)}`}
                  className="group relative block h-48 overflow-hidden rounded-luna-sm border border-luna-line bg-luna-elevated shadow-md transition-colors duration-300 hover:border-luna-primary"
                >
                  <img
                    src={art.img}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-luna-bg via-luna-surface/40 to-transparent" />
                  <div className="absolute inset-x-0 bottom-3 flex flex-col items-center px-3 text-center">
                    <span className="luna-num text-[10px] uppercase tracking-wider text-luna-primary">
                      {String(i + 1).padStart(2, '0')} • {art.tag}
                    </span>
                    <span className="text-sm font-semibold text-luna-text transition-colors group-hover:text-luna-primary">{c.categoryName}</span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </LunaSection>
  )
}
