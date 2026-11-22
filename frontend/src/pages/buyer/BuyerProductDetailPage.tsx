import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../../components/buyer/buyerStyles'
import { ProductCard } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { BUY_POLICIES } from '../../components/guest/lunaHomeData'
import { money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { LotGallery } from '../../components/lot/LotGallery'
import { Icon } from '../../components/common/Icon'
import { productService } from '../../services/productService'

const date = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/**
 * Chi tiết sản phẩm Mua trên sàn của buyer (Chi_tiết_mua_ngay_buyer.html): GET /product/{id}, sản phẩm cùng danh mục.
 * Backend chưa có API đặt mua sản phẩm giá cố định (VNPAY giữ hàng / COD) nên nút đặt mua hiện "Sắp có".
 */
export function BuyerProductDetailPage() {
  const { productId = '' } = useParams()
  return (
    <BuyerLayout title="Chi tiết sản phẩm">
      <Detail key={productId} productId={productId} />
    </BuyerLayout>
  )
}

function Detail({ productId }: { productId: string }) {
  const data = useAsync(() => productService.detail(productId), productId)
  const p = data.data
  const similar = useAsync(
    () => (p ? productService.list({ categoryId: p.categoryId, page: 1, size: 5 }).then((r) => r.items.filter((x) => x.productId !== p.productId).slice(0, 4)) : Promise.resolve([])),
    `similar-${p?.productId ?? ''}`,
  )
  const [tab, setTab] = useState<'desc' | 'cond' | 'spec'>('desc')
  const [pay, setPay] = useState<'vnpay' | 'cod'>('vnpay')

  if (data.loading) {
    return (
      <div className="grid gap-6 lg:grid-cols-12" aria-busy="true">
        <div className="h-[30rem] rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse lg:col-span-7" />
        <div className="h-[30rem] rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse lg:col-span-5" />
      </div>
    )
  }
  if (!p) {
    return (
      <EmptyBlock icon="search_off" title="Sản phẩm không tồn tại hoặc đã ngừng bán" text="Sản phẩm có thể đã được bán, đang chờ kiểm duyệt hoặc đường dẫn không đúng.">
        <Link to="/buyer/mua-tren-san" className={btnPrimary}>Xem sản phẩm khác</Link>
      </EmptyBlock>
    )
  }

  const stock = p.stockQuantity
  const images = p.images?.length ? p.images : p.imageUrl ? [{ url: p.imageUrl, caption: p.productName }] : []
  const specs: [string, string][] = [
    ['Danh mục', p.categoryName],
    ['Thương hiệu', p.brand || '—'],
    ['Mã sản phẩm', p.productId],
    ['Còn lại', stock != null ? `${stock} sản phẩm` : 'Có sẵn'],
    ['Ngày niêm yết', date(p.createdAt)],
    ...((p.attributes ?? []).map((a) => [a.label, a.value]) as [string, string][]),
  ]

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Vị trí" className="flex flex-wrap items-center gap-1.5 text-xs text-luna-body">
        <Link to="/buyer/home" className="hover:text-luna-primary">Trang chủ</Link><span>/</span>
        <Link to="/buyer/mua-tren-san" className="hover:text-luna-primary">Mua trên sàn</Link><span>/</span>
        <Link to={`/buyer/mua-tren-san?danh-muc=${encodeURIComponent(p.categoryId)}`} className="hover:text-luna-primary">{p.categoryName}</Link><span>/</span>
        <span className="line-clamp-1 max-w-[16rem] text-luna-text">{p.productName}</span>
        <span className="luna-num ml-auto rounded-full border border-luna-line px-2.5 py-0.5 text-[11px] text-luna-primary">Mã: {p.productId}</span>
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <LotGallery images={images} title={p.productName} />
          <div className="rounded-luna border border-luna-line bg-luna-elevated/50">
            <div role="tablist" aria-label="Thông tin sản phẩm" className="flex overflow-x-auto border-b border-luna-line">
              {([['desc', 'Mô tả chi tiết'], ['cond', 'Tình trạng'], ['spec', 'Thông số']] as const).map(([k, l]) => (
                <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`whitespace-nowrap border-b-2 px-5 py-3.5 text-sm font-semibold transition-colors ${tab === k ? 'border-luna-primary text-luna-primary' : 'border-transparent text-luna-body hover:text-luna-text'}`}>{l}</button>
              ))}
            </div>
            <div role="tabpanel" className="p-6 text-sm leading-relaxed text-luna-body">
              {tab === 'desc' && <p className="whitespace-pre-line">{p.description || 'Người bán chưa cung cấp mô tả chi tiết.'}</p>}
              {tab === 'cond' && <p className="whitespace-pre-line">{p.conditionNote || 'Sản phẩm đã qua kiểm duyệt của Luna Cyana. Người bán chưa ghi chú thêm về tình trạng.'}</p>}
              {tab === 'spec' && (
                <dl className="grid gap-3 sm:grid-cols-2">
                  {specs.map(([k, v]) => (
                    <div key={k} className="rounded-luna-sm border border-luna-line bg-luna-surface/50 p-3">
                      <dt className="text-[11px] uppercase tracking-wider text-luna-body">{k}</dt>
                      <dd className="mt-1 break-words font-semibold text-luna-text">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </div>
        </div>

        <aside className="flex flex-col gap-5 rounded-luna border border-luna-primary/30 bg-luna-elevated/60 p-6 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] lg:sticky lg:top-24 lg:col-span-5">
          <div className="flex flex-wrap gap-2">
            <Pill tone="cyan">Mua trên sàn{stock != null ? ` • còn ${stock}` : ''}</Pill>
            <Pill tone="ok" icon="verified_user">Đã kiểm duyệt</Pill>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-primary">{[p.categoryName, p.brand].filter(Boolean).join(' · ')}</p>
            <h1 className="mt-1 text-2xl font-semibold leading-snug text-luna-text">{p.productName}</h1>
          </div>
          <div className="rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Giá bán</p>
            <p className="luna-num mt-1 text-3xl font-bold text-luna-primary">{money(p.price)}</p>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-luna-body">Phương thức thanh toán</legend>
            {([
              ['vnpay', 'VNPAY — thanh toán trước', 'Sản phẩm được giữ cho bạn trong thời gian thanh toán.'],
              ['cod', 'Thanh toán khi nhận hàng (COD)', 'Trả tiền cho nhân viên GHN khi nhận, được đồng kiểm.'],
            ] as const).map(([k, t, d]) => (
              <label key={k} className={`flex cursor-pointer gap-3 rounded-luna-sm border p-3.5 transition-colors ${pay === k ? 'border-luna-primary bg-luna-primary/5' : 'border-luna-line'}`}>
                <input type="radio" name="pay" checked={pay === k} onChange={() => setPay(k)} className="mt-1 size-4 accent-luna-primary" />
                <span><span className="block text-sm font-semibold text-luna-text">{t}</span><span className="mt-0.5 block text-xs text-luna-body">{d}</span></span>
              </label>
            ))}
          </fieldset>

          <button type="button" disabled className={`${btnPrimary} w-full !py-3.5 !text-sm`}>
            <Icon name="shopping_bag" className="text-lg" />Đặt mua · Sắp có
          </button>
          <p className="rounded-luna-sm border border-luna-primary/30 bg-luna-primary/10 p-3 text-xs leading-relaxed text-luna-primary-soft">
            Chức năng đặt mua sản phẩm giá cố định đang được hoàn thiện. Hiện bạn có thể tham gia các <Link to="/buyer/auctions" className="font-semibold text-luna-primary hover:underline">phiên đấu giá</Link>.
          </p>
          <Link to="/huong-dan" className={`${btnGhost} w-full`}><Icon name="support_agent" className="text-base" />Hướng dẫn mua hàng</Link>
        </aside>
      </div>

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {BUY_POLICIES.map((b) => (
          <li key={b.title} className="flex gap-3 rounded-luna border border-luna-line bg-luna-card/70 p-4">
            <Icon name={b.icon} className="text-2xl text-luna-primary" />
            <div>
              <h3 className="text-sm font-semibold text-luna-text">{b.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-luna-body">{b.body}</p>
            </div>
          </li>
        ))}
      </ul>

      {(similar.data?.length ?? 0) > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-xl font-semibold text-luna-text">Sản phẩm tương tự</h2>
            <Link to={`/buyer/mua-tren-san?danh-muc=${encodeURIComponent(p.categoryId)}`} className="flex items-center gap-1 text-sm font-semibold text-luna-primary hover:underline">Xem tất cả <Icon name="chevron_right" className="text-lg" /></Link>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 2xl:grid-cols-4">
            {similar.data!.map((x) => <ProductCard key={x.productId} product={x} categoryName={p.categoryName} href={`/buyer/mua-tren-san/${encodeURIComponent(x.productId)}`} />)}
          </div>
        </section>
      )}
    </div>
  )
}
