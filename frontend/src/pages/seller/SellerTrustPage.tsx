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

/** Ngưỡng điểm (Đặc tả v0.8, mục 8.2, BR-REP-02) */
const LEVELS = [
  { range: '80 – 100', label: 'Bình thường', text: 'Không hạn chế.', tone: 'ok' },
  { range: '50 – 79', label: 'Cảnh báo', text: 'Hiện cảnh báo, chưa hạn chế chức năng.', tone: 'warn' },
  { range: '20 – 49', label: 'Hạn chế tự động', text: 'Không đăng sản phẩm mới hay ký gửi mới; vẫn cập nhật được số lượng sản phẩm đã đăng.', tone: 'alert' },
  { range: 'Dưới 20', label: 'Khóa tự động', text: 'Tài khoản bị khóa và Admin được báo. Admin mở khóa phải đặt lại điểm từ 20 trở lên.', tone: 'alert' },
] as const

/** Quy tắc điểm uy tín người bán (Đặc tả v0.8, mục 8.3) */
const RULES = [
  { delta: '+2', id: 'REP-02', title: 'Đơn hoàn tất', text: 'Giao thành công và qua 7 ngày không có yêu cầu trả hàng. Tối đa 10 điểm mỗi ngày, không vượt 100 điểm.', tone: 'ok' },
  { delta: '−10', id: 'REP-03', title: 'Hủy đơn từ giờ 24 đến 48', text: 'Hủy đơn khi GHN chưa lấy hàng trong khoảng 24 đến 48 giờ kể từ lúc người mua đặt. Từ chối trong 1 giờ đầu hoặc hủy trước giờ 24 không bị trừ; bất khả kháng đã được xác minh cũng không bị trừ.', tone: 'warn' },
  { delta: '−20', id: 'REP-06', title: 'Không tạo vận đơn sau 72 giờ', text: 'Đơn tự hủy và hoàn tiền người mua. Đã tạo vận đơn đúng hạn mà GHN không đến lấy thì không bị trừ.', tone: 'alert' },
  { delta: '−30', id: 'REP-05', title: 'Hàng Premium bị từ chối', text: 'Hàng tới kho sai khác nghiêm trọng so với hồ sơ hoặc nghi hàng giả.', tone: 'alert' },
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

          <section aria-labelledby="levels-h" className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
            <h2 id="levels-h" className="mb-1 flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="stairs" className="text-xl text-luna-primary" />Ngưỡng điểm</h2>
            <p className="mb-4 text-sm text-luna-body">Hạn chế không hủy các phiên hoặc đơn đang chạy; nghĩa vụ đã phát sinh vẫn phải hoàn tất.</p>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {LEVELS.map((l) => {
                const active = score != null && (l.range === 'Dưới 20' ? score < 20 : score >= Number(l.range.split(' ')[0]) && score <= Number(l.range.split(' ').pop()))
                const color = l.tone === 'ok' ? 'text-luna-success' : l.tone === 'warn' ? 'text-luna-warning' : 'text-luna-danger'
                return (
                  <li key={l.range} className={`flex flex-col gap-1 rounded-luna-sm border p-4 ${active ? 'border-luna-primary bg-luna-primary/10' : 'border-luna-line bg-luna-surface/50'}`}>
                    <p className={`luna-num text-xl font-bold ${color}`}>{l.range}</p>
                    <p className="text-sm font-semibold text-luna-text">{l.label}{active && <span className="ml-2 text-xs font-normal text-luna-primary">· mức hiện tại</span>}</p>
                    <p className="text-xs leading-relaxed text-luna-body">{l.text}</p>
                  </li>
                )
              })}
            </ul>
            <div className="mt-4">
            <Banner tone="info" icon="gavel" title="Khiếu nại điểm trong 7 ngày">
              Không đồng ý với một lần trừ điểm, bạn gửi yêu cầu qua bộ phận hỗ trợ trong 7 ngày kể từ khi bị trừ. Bộ phận hỗ trợ đề xuất, Admin duyệt; nếu được chấp nhận, điểm được hoàn và ghi một dòng
              đảo trong lịch sử, không xóa dòng cũ.
            </Banner>
            </div>
          </section>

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
