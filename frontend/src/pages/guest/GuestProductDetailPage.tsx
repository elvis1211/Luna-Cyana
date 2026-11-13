import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { FallbackImg, ProductCard } from '../../components/guest/LunaCards'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { BUY_POLICIES, categoryArt } from '../../components/guest/lunaHomeData'
import { money } from '../../components/guest/lunaFormat'
import { Breadcrumb, EmptyBlock, LunaSection, SectionHeading } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { productService } from '../../services/productService'

const formatDate = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function GuestProductDetailPage() {
  const { productId = '' } = useParams()
  const data = useAsync(() => productService.detail(productId), productId)
  const p = data.data
  const similar = useAsync(
    () =>
      p
        ? productService.list({ categoryId: p.categoryId, page: 1, size: 5 }).then((r) => r.items.filter((x) => x.productId !== p.productId).slice(0, 4))
        : Promise.resolve([]),
    `similar-${p?.categoryId ?? ''}-${p?.productId ?? ''}`,
  )
  const [shot, setShot] = useState(0)
  const [tab, setTab] = useState<'desc' | 'cond' | 'spec'>('desc')
  const [pay, setPay] = useState<'vnpay' | 'cod'>('vnpay')

  if (data.loading) {
    return (
      <LunaLayout title="Chi tiết sản phẩm">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:px-12" aria-busy="true" aria-label="Đang tải">
          <div className="h-[32rem] motion-safe:animate-pulse rounded-luna border border-luna-line bg-luna-mid/50" />
          <div className="h-[32rem] motion-safe:animate-pulse rounded-luna border border-luna-line bg-luna-mid/50" />
        </div>
      </LunaLayout>
    )
  }

  if (!p) {
    return (
      <LunaLayout title="Không tìm thấy sản phẩm">
        <LunaSection>
          <EmptyBlock icon="search_off" title="Sản phẩm không tồn tại hoặc đã ngừng bán" text="Sản phẩm có thể đã được bán, đang chờ kiểm duyệt hoặc đường dẫn không đúng.">
            <Link to="/mua-ngay" className="rounded-full bg-luna-cyan px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-deep">Xem sản phẩm khác</Link>
          </EmptyBlock>
        </LunaSection>
      </LunaLayout>
    )
  }

  const images = p.images?.length ? p.images : [{ url: '', caption: p.productName }]
  const current = images[Math.min(shot, images.length - 1)]
  const stock = p.stockQuantity
  const productHref = `/mua-ngay/${encodeURIComponent(p.productId)}`
  const attrs: [string, string][] = [
    ['Danh mục', p.categoryName],
    ['Thương hiệu', p.brand || '—'],
    ['Mã sản phẩm', p.productId],
    ['Còn lại', stock != null ? `${stock} sản phẩm` : 'Có sẵn'],
    ['Ngày niêm yết', formatDate(p.createdAt)],
    ['Tình trạng', p.conditionNote ? 'Có báo cáo thẩm định' : 'Đã kiểm duyệt'],
  ]

  return (
    <LunaLayout title={p.productName}>
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 px-6 pt-8 md:flex-row md:items-center lg:px-12">
        <Breadcrumb items={[
          { label: 'Trang chủ', to: '/' },
          { label: 'Mua ngay', to: '/mua-ngay' },
          { label: p.categoryName, to: `/danh-muc/${encodeURIComponent(p.categoryId)}` },
          { label: p.productName },
        ]} />
        <span className="luna-num text-[11px] uppercase tracking-wider text-luna-mist">Mã kiểm định: {p.productId}</span>
      </div>

      <section className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:px-12">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="relative aspect-[4/3] overflow-hidden rounded-luna border border-luna-line bg-luna-low">
            <FallbackImg src={current.url || null} categoryName={p.categoryName} alt={current.caption || p.productName} />
            <div className="absolute left-4 top-4 flex flex-wrap gap-2">
              <span className="rounded-full bg-luna-teal/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-luna-ink">
                Mua ngay{stock != null ? ` • còn ${stock}` : ''}
              </span>
              <span className="flex items-center gap-1 rounded-full border border-luna-cyan/50 bg-luna-deep/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-luna-cyan">
                <Icon name="verified_user" className="text-sm" />Đã kiểm định
              </span>
            </div>
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-2">
              {images.slice(0, 10).map((img, i) => (
                <button key={`${img.url}-${i}`} type="button" onClick={() => setShot(i)} aria-label={`Xem ảnh ${i + 1}`} aria-pressed={i === shot}
                  className={`aspect-square overflow-hidden rounded-luna-sm border-2 transition-colors ${i === shot ? 'border-luna-cyan' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                  <FallbackImg src={img.url} categoryName={p.categoryName} alt="" />
                </button>
              ))}
            </div>
          )}

          <div className="rounded-luna border border-luna-line bg-luna-mid/50">
            <div role="tablist" aria-label="Thông tin sản phẩm" className="flex overflow-x-auto border-b border-luna-line">
              {([['desc', 'Mô tả chi tiết'], ['cond', 'Tình trạng sản phẩm'], ['spec', 'Thông số']] as const).map(([k, l]) => (
                <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`whitespace-nowrap border-b-2 px-5 py-3.5 text-sm font-semibold transition-colors ${tab === k ? 'border-luna-cyan text-luna-cyan' : 'border-transparent text-luna-mist hover:text-luna-ink'}`}>
                  {l}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="p-6">
              {tab === 'desc' && (
                <div className="flex flex-col gap-3">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-cyan">{categoryArt(p.categoryName).tag}</span>
                  <h3 className="text-2xl font-bold text-luna-ink">{p.productName}</h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-luna-mist">{p.description || 'Người bán chưa cung cấp mô tả chi tiết.'}</p>
                </div>
              )}
              {tab === 'cond' && (
                <div className="flex flex-col gap-4">
                  <p className="flex items-center gap-2 text-sm font-bold text-luna-ink"><Icon name="verified" className="text-lg text-luna-cyan" />Báo cáo thẩm định vật lý thực tế</p>
                  <p className="text-sm leading-relaxed text-luna-mist">{p.conditionNote || 'Sản phẩm đã qua vòng kiểm duyệt của Luna Cyana. Báo cáo tình trạng chi tiết được gửi kèm đơn hàng.'}</p>
                  <div className="flex items-start gap-3 rounded-luna-sm border border-luna-cyan/30 bg-luna-cyan/5 p-4">
                    <Icon name="nfc" className="text-2xl text-luna-cyan" />
                    <p className="text-xs text-luna-mist"><strong className="text-luna-ink">Thẻ bảo chứng vật lý Luna Cyana</strong> — kèm tem hologram chống hàng giả độc bản và chip NFC định danh.</p>
                  </div>
                </div>
              )}
              {tab === 'spec' && (
                <dl className="grid gap-3 sm:grid-cols-2">
                  {attrs.map(([k, v]) => (
                    <div key={k} className="rounded-luna-sm border border-luna-line bg-luna-low p-4">
                      <dt className="text-[11px] uppercase tracking-wider text-luna-mist">{k}</dt>
                      <dd className="mt-1 text-sm font-semibold text-luna-ink">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </div>
        </div>

        <aside className="flex flex-col gap-5 rounded-luna border border-luna-line bg-luna-mid/80 p-6 shadow-2xl lg:sticky lg:top-24 lg:self-start">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-cyan">{[p.categoryName, p.brand].filter(Boolean).join(' · ')}</span>
            <h1 className="mt-1 text-3xl font-bold uppercase text-luna-ink">{p.productName}</h1>
          </div>
          <div className="rounded-luna-sm border border-luna-cyan/30 bg-luna-deep p-4">
            <p className="luna-num text-3xl font-bold text-luna-cyan">{money(p.price)}</p>
            <p className="mt-1 flex items-center gap-1 text-[11px] text-luna-mist"><Icon name="check_circle" className="text-sm text-luna-cyan" />Giá niêm yết chính thức</p>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {attrs.slice(0, 4).map(([k, v]) => (
              <div key={k} className="rounded-luna-sm border border-luna-line bg-luna-low p-3">
                <dt className="text-[11px] uppercase tracking-wider text-luna-mist">{k}</dt>
                <dd className="mt-0.5 truncate font-semibold text-luna-ink">{v}</dd>
              </div>
            ))}
          </dl>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-sans text-xs font-semibold uppercase tracking-wider text-luna-mist">Phương thức giao dịch đề xuất</legend>
            {([
              ['vnpay', 'Cổng VNPAY (Bảo lưu 15 phút)', 'Sản phẩm được tạm khóa giữ giỏ hàng cho bạn trong 15 phút để hoàn tất thủ tục ngân hàng, không gia hạn thêm nếu quá hạn.', true],
              ['cod', 'Thanh toán khi nhận hàng (COD) — GHN', 'Bưu tá bàn giao đặc biệt, cho phép kiểm tra vật lý đồng kiểm tại nhà trước khi thanh toán.', false],
            ] as const).map(([k, t, d, rec]) => (
              <label key={k} className={`flex cursor-pointer gap-3 rounded-luna-sm border p-4 transition-colors ${pay === k ? 'border-luna-cyan bg-luna-cyan/5 shadow-[0_0_16px_rgb(116_220_229/0.15)]' : 'border-luna-line bg-luna-low'}`}>
                <input type="radio" name="pay" checked={pay === k} onChange={() => setPay(k)} className="mt-1 size-4 accent-[#74dce5]" />
                <span>
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-luna-ink">
                    {t}{rec && <span className="rounded-full bg-luna-cyan/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-luna-cyan">Khuyên dùng</span>}
                  </span>
                  <span className="mt-1 block text-xs text-luna-mist">{d}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <Link to="/login" state={{ from: productHref }} className="flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-luna-cyan to-luna-teal py-3.5 text-sm font-bold uppercase tracking-wider text-luna-deep shadow-[0_0_20px_rgb(116_220_229/0.35)]">
            <Icon name="login" className="text-xl" />Đăng nhập để mua
          </Link>
          <p className="text-center text-xs text-luna-mist">Bạn cần đăng nhập và hoàn thiện hồ sơ (số điện thoại, địa chỉ) để đặt hàng.</p>
          <a href="tel:19008899" className="flex items-center justify-between rounded-luna-sm border border-luna-line bg-luna-low px-4 py-3 text-xs text-luna-mist hover:border-luna-cyan">
            <span className="flex items-center gap-2"><Icon name="support_agent" className="text-lg text-luna-cyan" />Tư vấn chuyên gia Concierge 24/7:</span>
            <span className="luna-num text-base font-bold text-luna-ink">1900 8899</span>
          </a>
        </aside>
      </section>

      <section aria-label="Cam kết giao dịch" className="w-full border-y border-luna-line/60 bg-luna-abyss px-6 py-10 lg:px-12">
        <ul className="mx-auto grid max-w-7xl grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {BUY_POLICIES.map((b) => (
            <li key={b.title} className="flex gap-3">
              <Icon name={b.icon} className="text-2xl text-luna-cyan" />
              <div>
                <h3 className="font-sans text-sm font-bold text-luna-ink">{b.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-luna-mist">{b.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {(similar.data?.length ?? 0) > 0 && (
        <LunaSection>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <SectionHeading eyebrow={`Cùng danh mục ${p.categoryName}`} title="SẢN PHẨM TƯƠNG TỰ" />
            <Link to={`/mua-ngay?danh-muc=${encodeURIComponent(p.categoryId)}`} className="inline-flex items-center gap-1 text-sm font-semibold text-luna-cyan">
              Xem tất cả danh mục <Icon name="arrow_forward" className="text-lg" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {similar.data!.map((x) => <ProductCard key={x.productId} product={x} categoryName={p.categoryName} />)}
          </div>
        </LunaSection>
      )}
    </LunaLayout>
  )
}
