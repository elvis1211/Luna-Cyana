import { Link } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { SellerAccountTabs } from '../../components/seller/SellerAccountTabs'
import { Banner, PageHeader } from '../../components/buyer/BuyerUi'
import { btnGhost } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { getMyProfile } from '../../services/api/profileApi'
import { sellerPublicService } from '../../services/sellerPublicService'

const BASE = 100

/** Quy tắc điểm uy tín người bán đã chốt (docs/business-rules.md, REP-01 → REP-07) */
const RULES = [
  { delta: '+2', id: 'REP-02', title: 'Giao dịch thành công', text: 'Người mua nhận hàng và giao dịch hoàn tất.', tone: 'ok' },
  { delta: '−10', id: 'REP-03', title: 'Huỷ giao dịch không chính đáng', text: 'Tự ý huỷ sau khi đã có người mua hoặc từ chối bàn giao không có lý do hợp lệ. Huỷ do người mua yêu cầu và bạn chấp thuận thì không trừ điểm.', tone: 'warn' },
  { delta: '−20', id: 'REP-06', title: 'Không bàn giao hàng', text: 'Quá 72 giờ kể từ khi người mua thanh toán mà GHN chưa nhận hàng: đơn bị huỷ, hoàn tiền người mua.', tone: 'alert' },
  { delta: '−30', id: 'REP-05', title: 'Vi phạm nghiêm trọng', text: 'Mô tả sai tình trạng, hàng giả, gian lận giá.', tone: 'alert' },
] as const

/** Điểm uy tín người bán (Điểm_uy_tín_seller.html) */
export function SellerTrustPage() {
  return (
    <SellerLayout title="Điểm uy tín">
      <Trust />
    </SellerLayout>
  )
}

function Trust() {
  const res = useAsync(async () => {
    const me = await getMyProfile()
    const pub = await sellerPublicService.getSellerProfile(String(me.user_id)).catch(() => null)
    return { me, pub }
  }, 'seller-trust')

  const score = res.data?.pub?.reputation_score ?? null
  const diff = score != null ? score - BASE : null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader trail={['Kênh người bán', 'Thiết lập gian hàng', 'Điểm uy tín']} title="Điểm uy tín người bán" text="Điểm uy tín phản ánh việc giao dịch đúng hạn và đúng mô tả. Người mua thấy điểm này trên trang cửa hàng và phiên đấu giá của bạn." />
      <SellerAccountTabs score={score} />

      {res.loading ? (
        <div className="h-64 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
      ) : !res.data ? (
        <EmptyBlock icon="cloud_off" title="Không tải được điểm uy tín" text={res.error || 'Vui lòng thử lại sau.'} />
      ) : (
        <>
          <section className="relative grid gap-6 overflow-hidden rounded-luna border border-luna-line bg-gradient-to-br from-luna-elevated/80 via-luna-card to-luna-surface p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
            <div className="pointer-events-none absolute -left-20 -top-24 size-80 rounded-full bg-luna-primary/10 blur-3xl" aria-hidden="true" />
            <div className="relative flex items-center gap-6 lg:col-span-5">
              <div className="grid size-36 shrink-0 place-items-center rounded-full border-4 border-luna-primary/40 bg-luna-surface/60 shadow-[0_0_48px_rgb(116_220_229/0.2)]">
                <div className="text-center">
                  <p className="luna-num text-5xl font-bold text-luna-primary">{score ?? '—'}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-luna-body">điểm</p>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">Điểm hiện tại</p>
                <p className="mt-1 text-sm text-luna-body">Khởi điểm <span className="luna-num text-luna-text">{BASE}</span> điểm cho mỗi vai trò.</p>
                {diff != null && (
                  <p className={`luna-num mt-2 flex items-center gap-1 text-sm font-semibold ${diff >= 0 ? 'text-luna-success' : 'text-luna-danger'}`}>
                    <Icon name={diff >= 0 ? 'trending_up' : 'trending_down'} className="text-base" />{diff >= 0 ? '+' : ''}{diff} so với khởi điểm
                  </p>
                )}
              </div>
            </div>
            <div className="relative flex flex-col gap-3 lg:col-span-7 lg:border-l lg:border-luna-line lg:pl-8">
              {score == null ? (
                <p className="text-sm leading-relaxed text-luna-body">Chưa đọc được điểm uy tín của tài khoản. Điểm sẽ hiện khi hệ thống có dữ liệu uy tín người bán.</p>
              ) : (
                <p className="text-sm leading-relaxed text-luna-body">{score >= BASE ? 'Tài khoản của bạn đang giữ uy tín tốt. Tiếp tục giao hàng đúng hạn và đúng mô tả để tăng điểm.' : 'Điểm đang thấp hơn khởi điểm. Ưu tiên bàn giao đúng hạn và mô tả chính xác để lấy lại uy tín.'}</p>
              )}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4 py-3"><p className="text-[11px] uppercase tracking-wider text-luna-body">Đánh giá</p><p className="luna-num mt-0.5 flex items-center gap-1 text-xl font-bold text-luna-text"><Icon name="star" className="text-lg text-luna-primary" />{res.data.pub?.rating ?? res.data.me.rating ?? '—'}</p></div>
                <div className="rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4 py-3"><p className="text-[11px] uppercase tracking-wider text-luna-body">Lượt đánh giá</p><p className="luna-num mt-0.5 text-xl font-bold text-luna-text">{res.data.pub?.review_count ?? res.data.me.review_count}</p></div>
                <div className="rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4 py-3"><p className="text-[11px] uppercase tracking-wider text-luna-body">Bán thành công</p><p className="luna-num mt-0.5 text-xl font-bold text-luna-text">{res.data.pub?.sell_through_rate != null ? `${Math.round(res.data.pub.sell_through_rate * 100)}%` : '—'}</p></div>
              </div>
            </div>
          </section>

          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">Minh bạch</p>
                <h2 className="text-lg font-semibold text-luna-text">Quy tắc cộng & trừ điểm</h2>
              </div>
              <Link to="/huong-dan/nguoi-ban" className={btnGhost}>Hướng dẫn người bán<Icon name="arrow_forward" className="text-base" /></Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {RULES.map((r) => (
                <div key={r.id} className={`flex flex-col gap-2 rounded-luna-sm border p-4 ${r.tone === 'ok' ? 'border-luna-success/30 bg-luna-success/10' : r.tone === 'warn' ? 'border-luna-primary/30 bg-luna-primary/10' : 'border-luna-danger/30 bg-luna-danger-fill/20'}`}>
                  <p className={`luna-num text-3xl font-bold ${r.tone === 'ok' ? 'text-luna-success' : r.tone === 'warn' ? 'text-luna-primary-soft' : 'text-luna-danger'}`}>{r.delta}</p>
                  <h3 className="text-sm font-semibold text-luna-text">{r.title}</h3>
                  <p className="text-xs leading-relaxed text-luna-body">{r.text}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-luna-body">Mọi thay đổi điểm đều được lưu lý do, sự kiện và thời điểm. Không trừ điểm khi lỗi do hệ thống hoặc bất khả kháng đã được xác minh.</p>
          </section>

          <Banner tone="info" icon="info" title="Ngưỡng điểm đang được hoàn thiện">
            Các ngưỡng điểm dẫn đến cảnh báo, hạn chế đăng bán hoặc khoá tài khoản chưa được ban hành. Bạn sẽ được thông báo khi có quy định chính thức.
          </Banner>

          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
            <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="history" className="text-xl text-luna-primary" />Lịch sử biến động điểm</h2>
            <p className="mb-4 text-sm text-luna-body">Từng lần cộng / trừ điểm kèm đơn hoặc phiên liên quan.</p>
            <div className="flex flex-col items-center gap-2 rounded-luna-sm border border-dashed border-luna-line p-8 text-center">
              <Icon name="pending" className="text-3xl text-luna-body" />
              <p className="text-sm text-luna-body">Lịch sử điểm sẽ hiển thị ở đây khi hệ thống có dữ liệu uy tín người bán.</p>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
