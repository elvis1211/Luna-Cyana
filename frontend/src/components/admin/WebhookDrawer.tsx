// Ngăn chi tiết một sự kiện webhook / IPN: thông số, payload gốc, log phản hồi, phát lại.
import { useEffect, useState } from 'react'
import { Icon } from '../common/Icon'
import { API_BASE_URL } from '../../services/config'
import type { WebhookEvent } from '../../types/webhook'
import { RESULT_META, SOURCE_META, formatClock } from './webhookConfig'

function Field({ label, value, tone }: { label: string; value: string; tone?: 'cyan' | 'coral' }) {
  return (
    <div className="min-w-0 rounded-lg bg-luna-bg px-3 py-2.5">
      <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-luna-muted">{label}</dt>
      <dd className={`mt-1 break-all font-mono text-xs font-semibold ${tone === 'cyan' ? 'text-luna-primary' : tone === 'coral' ? 'text-luna-danger' : 'text-luna-text'}`}>{value}</dd>
    </div>
  )
}

/** Lệnh curl gửi lại đúng request gốc tới endpoint nhận (dùng khi đối soát với đối tác) */
function curlOf(e: WebhookEvent) {
  const url = `${API_BASE_URL.startsWith('http') ? API_BASE_URL : `https://<backend-host>${API_BASE_URL}`}${e.endpoint}`
  if (e.http_method === 'GET') {
    const qs = Object.entries(e.payload)
      .map(([k, v]) => `--data-urlencode '${k}=${String(v)}'`)
      .join(' \\\n  ')
    return `curl -G '${url}' \\\n  ${qs}`
  }
  return `curl -X POST '${url}' \\\n  -H 'Content-Type: application/json' \\\n  -d '${JSON.stringify(e.payload)}'`
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function WebhookDrawer({
  event,
  busy,
  error,
  onClose,
  onReplay,
}: {
  event: WebhookEvent
  busy: boolean
  error: string | null
  onClose: () => void
  onReplay: () => void
}) {
  const [copied, setCopied] = useState<'json' | 'curl' | 'fail' | null>(null)
  const meta = RESULT_META[event.result]
  const failed = event.result === 'FAILED'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  useEffect(() => {
    if (!copied) return
    const id = window.setTimeout(() => setCopied(null), 2000)
    return () => window.clearTimeout(id)
  }, [copied])

  async function doCopy(kind: 'json' | 'curl') {
    const ok = await copy(kind === 'json' ? JSON.stringify(event.payload, null, 2) : curlOf(event))
    setCopied(ok ? kind : 'fail')
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#010a11]/60 backdrop-blur-[2px]" onClick={busy ? undefined : onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="wh-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[460px] flex-col border-l border-white/10 bg-luna-surface shadow-[-24px_0_60px_rgb(1_10_17/0.6)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-white/5 p-5">
          <div className="min-w-0">
            <h2 id="wh-title" className="flex flex-wrap items-center gap-2 font-mono text-base font-bold text-luna-text">
              {event.event_type}
              <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${meta.badge}`}>{meta.short}</span>
            </h2>
            <p className="mt-1 font-mono text-xs text-luna-muted">Nhận lúc: {formatClock(event.received_at, true)} GMT+7</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-9 place-items-center rounded-lg text-luna-body hover:bg-white/5 hover:text-luna-text">
            <Icon name="close" className="text-xl" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-luna-body">
              <Icon name="info" className="text-base" /> Thông số vận hành & định danh
            </h3>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              <Field label="Nguồn" value={`${SOURCE_META[event.source].label} · ${event.http_method}`} />
              <Field label="IP nguồn" value={event.source_ip} tone="cyan" />
              <Field label="Chữ ký" value={event.signature_valid ? (event.source === 'VNPAY' ? 'HMAC-SHA512 khớp' : 'Token khớp') : 'Không khớp'} tone={event.signature_valid ? 'cyan' : 'coral'} />
              <Field label="Khoá idempotency" value={event.idempotency_key} />
              <Field label="Endpoint nhận" value={event.endpoint} />
              <Field label="Mã tham chiếu" value={event.reference} />
            </dl>
          </section>

          <section>
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-luna-body">
                <Icon name="code" className="text-base" /> Payload gốc (JSON)
              </h3>
              <button type="button" onClick={() => void doCopy('json')} className="inline-flex items-center gap-1 text-xs font-semibold text-luna-primary hover:text-luna-primary-soft">
                <Icon name={copied === 'json' ? 'check' : 'content_copy'} className="text-sm!" />
                {copied === 'json' ? 'Đã sao chép' : 'Sao chép JSON'}
              </button>
            </div>
            <pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-[#010a11] p-4 font-mono text-[11px] leading-5 text-luna-primary-soft/90">
              {JSON.stringify(event.payload, null, 2)}
            </pre>
          </section>

          {event.response_log && (
            <section>
              <h3 className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] ${failed || event.result === 'REJECTED' ? 'text-luna-danger' : 'text-luna-body'}`}>
                <Icon name="terminal" className="text-base" /> Phản hồi hệ thống
              </h3>
              <pre
                className={`mt-3 whitespace-pre-wrap rounded-lg border p-4 font-mono text-xs leading-5 ${
                  failed || event.result === 'REJECTED' ? 'border-luna-danger/40 bg-luna-danger-fill/40 text-luna-danger' : 'border-white/5 bg-luna-bg text-luna-text'
                }`}
              >
                {event.response_log}
              </pre>
            </section>
          )}

          <section className="flex items-start gap-3 rounded-xl border border-white/5 bg-luna-bg p-4 text-sm leading-6 text-luna-body">
            <Icon name="verified" className="text-xl text-luna-primary" />
            <p>
              <b className="text-luna-text">Đảm bảo idempotent:</b> khoá <span className="font-mono text-xs text-luna-primary">{event.idempotency_key}</span> chỉ được ghi nhận một
              lần. Khi phát lại, hệ thống kiểm tra khoá trước nên tiền không bị cộng hai lần.
              {event.result === 'REJECTED' && ' Sự kiện sai chữ ký hoặc sai số tiền không được phát lại; cần đối soát trực tiếp với đối tác.'}
            </p>
          </section>
          {error && (
            <p role="alert" className="flex items-start gap-2 text-sm text-luna-danger">
              <Icon name="error" className="text-base" />
              {error}
            </p>
          )}
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-white/5 p-5">
          <button
            type="button"
            onClick={() => void doCopy('curl')}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text hover:border-luna-primary/40 hover:text-luna-primary"
          >
            <Icon name={copied === 'curl' ? 'check' : 'terminal'} className="text-base" />
            {copied === 'curl' ? 'Đã sao chép' : copied === 'fail' ? 'Không sao chép được' : 'Sao chép cURL'}
          </button>
          <button
            type="button"
            disabled={!failed || busy}
            onClick={onReplay}
            title={failed ? undefined : 'Chỉ phát lại sự kiện xử lý thất bại'}
            className="nx-gold inline-flex min-h-10 items-center gap-2 px-4 disabled:opacity-40"
          >
            <Icon name="replay" className="text-base" />
            {busy ? 'Đang phát lại…' : 'Phát lại sự kiện'}
          </button>
        </footer>
      </aside>
    </div>
  )
}
