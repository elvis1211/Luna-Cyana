import { useEffect, useState } from 'react'
import { ErrorScreen, ErrorShell } from '../../components/common/ErrorScreen'
import { API_BASE_URL } from '../../services/config'

const CHECK_MS = 60_000
/** Endpoint công khai nhẹ dùng để thử lại kết nối */
const PROBE = `${API_BASE_URL}/auction/home_stats`

/** 503: máy chủ đang bảo trì. Tự kiểm tra lại mỗi 60 giây; máy chủ trả lời bình thường thì tải lại trang. */
export function MaintenancePage({ retryAfterSeconds }: { retryAfterSeconds?: number | null }) {
  const [checking, setChecking] = useState(false)
  const [nextAt, setNextAt] = useState(() => Date.now() + CHECK_MS)
  const [now, setNow] = useState(() => Date.now())
  const [lastFailed, setLastFailed] = useState(false)

  async function check() {
    setChecking(true)
    try {
      const res = await fetch(PROBE, { credentials: 'include' })
      if (res.status !== 503) {
        window.location.reload()
        return
      }
      setLastFailed(true)
    } catch {
      setLastFailed(true)
    } finally {
      setChecking(false)
      setNextAt(Date.now() + CHECK_MS)
    }
  }

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (checking) return
    const id = window.setTimeout(() => void check(), Math.max(0, nextAt - Date.now()))
    return () => window.clearTimeout(id)
  }, [nextAt, checking])

  const remain = Math.max(0, Math.ceil((nextAt - now) / 1000))
  const eta = retryAfterSeconds ? Math.ceil(retryAfterSeconds / 60) : null

  return (
    <ErrorShell>
      <ErrorScreen
        code="503"
        label="Bảo trì hệ thống"
        icon="construction"
        title="Hệ thống đang bảo trì"
        actions={[{ label: checking ? 'Đang kiểm tra…' : 'Thử kết nối lại', icon: 'refresh', onClick: () => void check(), primary: true }]}
        extra={
          <dl className="grid w-full grid-cols-1 gap-3 rounded-xl border border-white/10 bg-luna-surface p-5 text-left sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wider text-luna-muted">Thời gian dự kiến</dt>
              <dd className="mt-1 text-xl font-bold text-luna-primary">{eta ? `~${eta} phút` : 'Trong ít phút'}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-luna-muted">Tự kiểm tra lại sau</dt>
              <dd className="mt-1 font-mono text-xl font-bold text-luna-text" aria-live="polite">
                {checking ? '…' : `${remain}s`}
              </dd>
            </div>
            {lastFailed && <dd className="text-xs text-luna-muted sm:col-span-2">Máy chủ vẫn đang bảo trì. Trang sẽ tự mở lại khi kết nối được.</dd>}
          </dl>
        }
      >
        Chúng tôi đang nâng cấp hệ thống. Lượt đặt giá, tiền cọc và số dư ví của bạn được giữ nguyên; các phiên đang diễn ra sẽ được xử lý theo quy chế sau khi hệ thống hoạt động lại.
      </ErrorScreen>
    </ErrorShell>
  )
}
