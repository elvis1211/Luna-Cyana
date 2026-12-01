import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Notice } from '../../components/admin/staffAdminUi'
import { adminCard, formatViDate } from '../../components/admin/staffAdminConfig'
import { EmailPreview, ShortPreview } from '../../components/admin/TemplatePreview'
import { getErrorMessage } from '../../services/apiError'
import { notificationTemplateService } from '../../services/notificationTemplateService'
import type { EmailContent, NotificationTemplate, TemplateChannel } from '../../types/notificationTemplate'
import { checkTemplate } from '../../utils/templateMarkdown'

type Draft = { email: EmailContent | null; short_text: string | null }
type FieldKey = 'subject' | 'body' | 'cta' | 'short'

const CHANNEL_LABEL: Record<TemplateChannel, string> = { EMAIL: 'Email', SMS: 'SMS', PUSH: 'Push' }
const AUDIENCE: Record<NotificationTemplate['audience'], string> = { BUYER: 'Người mua', SELLER: 'Người bán', STAFF: 'Nhân viên', USER: 'Mọi người dùng' }
/**
 * Kênh đang gửi thật. Push/SMS chưa có kênh nhận (người mua chưa có thông báo đẩy / trong ứng dụng) nên tạm ẩn khỏi trang soạn;
 * nội dung ngắn đã lưu vẫn được giữ nguyên khi lưu Email (backend vẫn yêu cầu trường này). Có kênh rồi thì thêm vào đây.
 */
const SENT_CHANNELS: TemplateChannel[] = ['EMAIL']
const sentOnly = (t: NotificationTemplate): NotificationTemplate => ({ ...t, channels: t.channels.filter((c) => SENT_CHANNELS.includes(c)) })
const SUBJECT_MAX = 120
const SMS_MAX = 160

const toDraft = (t: NotificationTemplate): Draft => ({ email: t.email ? { ...t.email } : null, short_text: t.short_text })
const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b)

const fieldCls =
  'w-full rounded-lg border border-luna-line bg-luna-bg px-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary focus:outline-none'

function TemplateList({
  templates,
  selected,
  dirty,
  onSelect,
}: {
  templates: NotificationTemplate[] | null
  selected: string | null
  dirty: Set<string>
  onSelect: (key: string) => void
}) {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'ALL' | 'EMAIL' | 'SHORT'>('ALL')
  const rows = templates?.filter(
    (t) =>
      (filter === 'ALL' || (filter === 'EMAIL' ? t.channels.includes('EMAIL') : t.channels.some((c) => c !== 'EMAIL'))) &&
      (!q.trim() || t.name.toLowerCase().includes(q.trim().toLowerCase()) || t.trigger.toLowerCase().includes(q.trim().toLowerCase())),
  )
  const count = (f: typeof filter) => templates?.filter((t) => f === 'ALL' || (f === 'EMAIL' ? t.channels.includes('EMAIL') : t.channels.some((c) => c !== 'EMAIL'))).length ?? 0
  return (
    <section aria-label="Danh sách mẫu" className={`${adminCard} flex flex-col gap-3 p-4`}>
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm mẫu thông báo" placeholder="Tìm mẫu thông báo…" className={`${fieldCls} h-10 pl-9`} />
      </div>
      <div role="tablist" aria-label="Kênh" className="grid grid-cols-2 gap-1 rounded-lg bg-luna-bg p-1">
        {(
          [
            ['ALL', 'Tất cả'],
            ['EMAIL', 'Email'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            onClick={() => setFilter(id)}
            className={`min-h-9 rounded-md px-1 text-xs font-semibold ${filter === id ? 'bg-luna-card text-luna-primary' : 'text-luna-body hover:text-luna-text'}`}
          >
            {label} ({count(id)})
          </button>
        ))}
      </div>
      {!rows && <div className="h-64 animate-pulse rounded-lg bg-white/[0.03]" />}
      <ul className="flex flex-col gap-1.5">
        {rows?.map((t) => {
          const active = t.key === selected
          return (
            <li key={t.key}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(t.key)}
                className={`flex w-full flex-col gap-1.5 rounded-md border p-3 text-left transition ${active ? 'border-luna-primary/50 bg-luna-primary/10' : 'border-transparent hover:bg-white/[0.03]'}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-semibold ${active ? 'text-luna-primary' : 'text-luna-text'}`}>{t.name}</span>
                  <span
                    aria-label={dirty.has(t.key) ? 'Có thay đổi chưa xuất bản' : 'Đã lưu'}
                    title={dirty.has(t.key) ? 'Có thay đổi chưa xuất bản' : 'Đã lưu'}
                    className={`size-2 shrink-0 rounded-full ${dirty.has(t.key) ? 'bg-luna-warning' : 'bg-luna-primary'}`}
                  />
                </span>
                <span className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded bg-luna-card px-1.5 py-0.5 luna-num text-luna-text">{t.channels.map((c) => CHANNEL_LABEL[c]).join(' & ')}</span>
                  <span className="luna-num text-luna-muted">v{t.version} · {formatViDate(t.updated_at)}</span>
                </span>
                <span className="text-[11px] text-luna-muted">Bởi: {t.updated_by}</span>
              </button>
            </li>
          )
        })}
        {rows?.length === 0 && <li className="py-6 text-center text-sm text-luna-muted">Không có mẫu nào.</li>}
      </ul>
    </section>
  )
}

/** Kho mẫu có phiên bản; kiểm tra biến và thương hiệu; lưu có lý do và audit. */
export function AdminTemplatesPage() {
  const [params, setParams] = useSearchParams()
  const [templates, setTemplates] = useState<NotificationTemplate[] | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [tab, setTab] = useState<'EMAIL' | 'SHORT'>('EMAIL')
  const [mobile, setMobile] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'publish' | 'test' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const focused = useRef<FieldKey>('body')
  const subjectRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const ctaRef = useRef<HTMLInputElement>(null)
  const shortRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    let active = true
    notificationTemplateService
      .listTemplates()
      .then((d) => {
        if (!active) return
        setTemplates(d.templates.map(sentOnly).filter((t) => t.channels.length > 0))
        setError(null)
      })
      .catch((c) => active && setError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [tick])

  const selectedKey = params.get('t') ?? templates?.find((t) => t.key === 'AUCTION_WIN')?.key ?? templates?.[0]?.key ?? null
  const template = templates?.find((t) => t.key === selectedKey) ?? null
  const draft: Draft | null = template ? (drafts[template.key] ?? toDraft(template)) : null
  const dirty = new Set(templates?.filter((t) => drafts[t.key] && !sameDraft(drafts[t.key], toDraft(t))).map((t) => t.key) ?? [])
  const isDirty = template ? dirty.has(template.key) : false
  const hasEmail = Boolean(template?.channels.includes('EMAIL'))
  const hasShort = Boolean(template?.channels.some((c) => c !== 'EMAIL'))
  const activeTab = tab === 'EMAIL' && hasEmail ? 'EMAIL' : hasShort ? 'SHORT' : 'EMAIL'
  const check = template && draft ? checkTemplate(template, draft.email, draft.short_text) : null
  const blocking = Boolean(check && (check.brands.length || check.unknownVars.length))

  useEffect(() => {
    if (dirty.size === 0) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty.size])

  function patch(next: Partial<Draft> | ((d: Draft) => Draft)) {
    if (!template || !draft) return
    setDrafts((all) => ({ ...all, [template.key]: typeof next === 'function' ? next(draft) : { ...draft, ...next } }))
  }
  const patchEmail = (p: Partial<EmailContent>) => draft?.email && patch({ email: { ...draft.email, ...p } })

  /** Chèn hoặc bọc văn bản tại con trỏ của ô đang soạn */
  function insert(before: string, after = '', field: FieldKey = focused.current) {
    if (!draft) return
    const el = { subject: subjectRef, body: bodyRef, cta: ctaRef, short: shortRef }[field].current
    const value = field === 'short' ? (draft.short_text ?? '') : field === 'subject' ? (draft.email?.subject ?? '') : field === 'cta' ? (draft.email?.cta_label ?? '') : (draft.email?.body ?? '')
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const next = value.slice(0, start) + before + value.slice(start, end) + after + value.slice(end)
    if (field === 'short') patch({ short_text: next })
    else if (field === 'subject') patchEmail({ subject: next })
    else if (field === 'cta') patchEmail({ cta_label: next })
    else patchEmail({ body: next })
    requestAnimationFrame(() => {
      el?.focus()
      const pos = start + before.length + (end - start)
      el?.setSelectionRange(pos, pos)
    })
  }

  function select(key: string) {
    setParams({ t: key })
    setReason('')
    setReasonError(null)
    setActionError(null)
  }

  async function publish() {
    if (!template || !draft) return
    if (reason.trim().length < 10) {
      setReasonError('Lý do cập nhật tối thiểu 10 ký tự.')
      return
    }
    setBusy('publish')
    setActionError(null)
    try {
      const saved = await notificationTemplateService.publishTemplate(template.key, { ...draft, reason: reason.trim() })
      setTemplates((list) => list?.map((t) => (t.key === saved.key ? sentOnly(saved) : t)) ?? list)
      setDrafts((all) => {
        const next = { ...all }
        delete next[saved.key]
        return next
      })
      setReason('')
      setNotice(`Đã xuất bản "${saved.name}" phiên bản v${saved.version}. Email gửi tiếp theo sẽ dùng ngay nội dung này.`)
    } catch (c) {
      setActionError(getErrorMessage(c))
    } finally {
      setBusy(null)
    }
  }

  async function sendTest() {
    if (!template || !draft) return
    setBusy('test')
    setActionError(null)
    try {
      const res = await notificationTemplateService.sendTestTemplate(template.key, draft)
      setNotice(`Đã gửi bản thử (giá trị mẫu) tới: ${res.sent_to.join(', ')}.`)
    } catch (c) {
      setActionError(getErrorMessage(c))
    } finally {
      setBusy(null)
    }
  }

  const revert = () =>
    template &&
    setDrafts((all) => {
      const next = { ...all }
      delete next[template.key]
      return next
    })

  const toolBtn = 'grid size-8 place-items-center rounded-md text-luna-body hover:bg-white/5 hover:text-luna-primary'

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Mẫu email & thông báo</h1>
          <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-luna-primary/30 bg-luna-primary/5 px-3 py-1 text-xs font-medium uppercase tracking-wider text-luna-primary">
            <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" /> Thông báo tự động theo sự kiện
          </p>
          <p className="mt-2 max-w-3xl text-base text-luna-body">
            Quản lý kho mẫu email và thông báo. Mẫu được lưu có phiên bản và nhật ký audit. Gửi thử chỉ hỗ trợ email tới tài khoản Admin; các sự kiện gửi tự động chưa kết nối với kho mẫu này.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!isDirty}
            onClick={revert}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text hover:text-luna-primary disabled:opacity-40"
          >
            <Icon name="history" className="text-lg" />
            Khôi phục bản đã lưu
          </button>
          <button
            type="button"
            disabled={!template || !hasEmail || blocking || busy !== null}
            onClick={() => void sendTest()}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text hover:text-luna-primary disabled:opacity-40"
          >
            <Icon name="send" className="text-lg" />
            {busy === 'test' ? 'Đang gửi…' : 'Gửi thử cho tôi'}
          </button>
        </div>
      </header>

      <Notice message={notice} onClose={() => setNotice(null)} />
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được mẫu thông báo. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[260px_minmax(0,1fr)_minmax(0,1fr)]">
        <TemplateList templates={templates} selected={selectedKey} dirty={dirty} onSelect={select} />

        {template && draft ? (
          <section aria-labelledby="editor-title" className={`${adminCard} flex min-w-0 flex-col gap-4 p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-luna-muted">
                  {AUDIENCE[template.audience]} · {template.trigger}
                </p>
                <h2 id="editor-title" className="mt-1 text-xl font-semibold text-luna-text">{template.name}</h2>
              </div>
              <span className={`shrink-0 rounded-md border px-2 py-1 luna-num text-xs ${isDirty ? 'border-luna-warning/40 text-luna-warning' : 'border-luna-primary/30 text-luna-primary'}`}>
                v{template.version} · {isDirty ? 'Đang sửa' : 'Đã lưu'}
              </span>
            </div>

            {hasEmail && hasShort && (
              <div role="tablist" aria-label="Kênh soạn" className="grid grid-cols-2 gap-1 rounded-lg bg-luna-bg p-1">
                {(
                  [
                    ['EMAIL', 'Email'],
                    ['SHORT', template.channels.filter((c) => c !== 'EMAIL').map((c) => CHANNEL_LABEL[c]).join(' & ')],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === id}
                    onClick={() => setTab(id)}
                    className={`min-h-9 rounded-md text-sm font-semibold ${activeTab === id ? 'bg-luna-card text-luna-primary' : 'text-luna-body'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div>
              <p className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-luna-body">
                Chèn biến dữ liệu
                <span className="font-normal normal-case tracking-normal text-luna-muted">Bấm để chèn vào ô đang soạn</span>
              </p>
              {/* Mỗi biến hiện rõ ý nghĩa và giá trị ví dụ để Admin biết khi gửi thật biến sẽ được thay bằng gì */}
              <div className="mt-2 grid gap-1.5 rounded-lg bg-luna-bg p-2 sm:grid-cols-2">
                {template.variables.map((v) => (
                  <button
                    key={v.name}
                    type="button"
                    title={`Chèn {{${v.name}}}: ${v.label}, ví dụ "${v.sample}"`}
                    aria-label={`Chèn biến ${v.label}, ví dụ ${v.sample}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insert(`{{${v.name}}}`, '', activeTab === 'SHORT' ? 'short' : focused.current === 'short' ? 'body' : focused.current)}
                    className="group flex min-w-0 flex-col items-start gap-0.5 rounded-md border border-white/10 px-2.5 py-2 text-left transition hover:border-luna-primary/60 hover:bg-luna-primary/[0.04]"
                  >
                    <span className="max-w-full truncate text-sm font-medium text-luna-text">{v.label}</span>
                    <span className="max-w-full truncate luna-num text-xs text-luna-body group-hover:text-luna-primary">{`{{${v.name}}}`}</span>
                    <span className="max-w-full truncate text-xs text-luna-muted">Ví dụ: {v.sample}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-luna-muted">
                Khi gửi, mỗi biến được thay bằng dữ liệu thật của người nhận (như phần Ví dụ).
              </p>
            </div>

            {activeTab === 'EMAIL' && draft.email ? (
              <>
                <div>
                  <label htmlFor="tpl-subject" className="flex justify-between text-xs font-medium uppercase tracking-wider text-luna-body">
                    <span>Tiêu đề email <span className="text-luna-danger">*</span></span>
                    <span className={`luna-num normal-case ${draft.email.subject.length > SUBJECT_MAX ? 'text-luna-danger' : 'text-luna-muted'}`}>
                      {draft.email.subject.length}/{SUBJECT_MAX}
                    </span>
                  </label>
                  <input
                    id="tpl-subject"
                    ref={subjectRef}
                    maxLength={SUBJECT_MAX}
                    value={draft.email.subject}
                    onFocus={() => (focused.current = 'subject')}
                    onChange={(e) => patchEmail({ subject: e.target.value })}
                    className={`${fieldCls} mt-1.5 h-11`}
                  />
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-luna-body">
                    Nội dung email <span className="font-normal normal-case tracking-normal text-luna-muted">(Markdown rút gọn · <code>!!</code> khối nổi bật · <code>!&gt;</code> cảnh báo)</span>
                  </p>
                  <div className="mt-1.5 overflow-hidden rounded-lg border border-luna-line focus-within:border-luna-primary">
                    <div role="toolbar" aria-label="Định dạng" className="flex flex-wrap gap-0.5 border-b border-white/5 bg-luna-surface p-1">
                      {(
                        [
                          ['format_bold', 'Đậm', '**', '**'],
                          ['format_italic', 'Nghiêng', '*', '*'],
                          ['link', 'Liên kết', '[', '](https://)'],
                          ['format_list_bulleted', 'Danh sách', '\n- ', ''],
                          ['format_quote', 'Trích dẫn', '\n> ', ''],
                          ['horizontal_rule', 'Đường kẻ', '\n---\n', ''],
                          ['crop_free', 'Khối nổi bật (mã, đếm ngược)', '\n!! ', ''],
                          ['warning', 'Khung cảnh báo', '\n!> ', ''],
                        ] as const
                      ).map(([icon, label, before, after]) => (
                        <button key={icon} type="button" aria-label={label} title={label} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(before, after, 'body')} className={toolBtn}>
                          <Icon name={icon} className="text-lg" />
                        </button>
                      ))}
                    </div>
                    <textarea
                      ref={bodyRef}
                      aria-label="Nội dung email"
                      rows={14}
                      value={draft.email.body}
                      onFocus={() => (focused.current = 'body')}
                      onChange={(e) => patchEmail({ body: e.target.value })}
                      className="block w-full resize-y bg-luna-bg px-3 py-3 luna-num text-[13px] leading-6 text-luna-text focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="tpl-cta" className="text-xs font-medium uppercase tracking-wider text-luna-body">
                    Nút hành động <span className="font-normal normal-case tracking-normal text-luna-muted">(để trống nếu không cần)</span>
                  </label>
                  <input
                    id="tpl-cta"
                    ref={ctaRef}
                    maxLength={40}
                    value={draft.email.cta_label}
                    onFocus={() => (focused.current = 'cta')}
                    onChange={(e) => patchEmail({ cta_label: e.target.value })}
                    className={`${fieldCls} mt-1.5 h-11`}
                  />
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="tpl-short" className="flex justify-between text-xs font-medium uppercase tracking-wider text-luna-body">
                  <span>Nội dung SMS / Push <span className="text-luna-danger">*</span></span>
                  {check?.smsLength !== null && check?.smsLength !== undefined && (
                    <span className={`luna-num normal-case ${check.smsLength > SMS_MAX ? 'text-luna-warning' : 'text-luna-muted'}`}>
                      {check.smsLength}/{SMS_MAX} ký tự (với giá trị mẫu)
                    </span>
                  )}
                </label>
                <textarea
                  id="tpl-short"
                  ref={shortRef}
                  rows={5}
                  maxLength={480}
                  value={draft.short_text ?? ''}
                  onFocus={() => (focused.current = 'short')}
                  onChange={(e) => patch({ short_text: e.target.value })}
                  className={`${fieldCls} mt-1.5 resize-y py-3 leading-6`}
                />
                {template.channels.includes('SMS') && <p className="mt-1 text-xs text-luna-muted">SMS nên viết không dấu; quá {SMS_MAX} ký tự sẽ bị tách thành nhiều tin.</p>}
              </div>
            )}

            {check && (
              <div
                className={`rounded-md border p-4 text-sm ${
                  blocking ? 'border-luna-danger/40 bg-luna-danger-fill/30' : check.missingRequired.length ? 'border-luna-warning/40 bg-luna-warning/[0.06]' : 'border-luna-primary/30 bg-luna-primary/[0.04]'
                }`}
              >
                <p className={`flex items-center gap-2 font-semibold ${blocking ? 'text-luna-danger' : 'text-luna-primary'}`}>
                  <Icon name={blocking ? 'gpp_bad' : 'verified'} className="text-lg" />
                  Kiểm tra nội dung: {blocking ? 'Không hợp lệ' : 'Hợp lệ'}
                </p>
                <ul className="mt-2 space-y-1 text-xs leading-5 text-luna-body">
                  <li>
                    {check.brands.length ? (
                      <span className="text-luna-danger">Có tên thương hiệu khác: {check.brands.join(', ')}. Xoá trước khi xuất bản.</span>
                    ) : (
                      'Không có tên thương hiệu khác (eBay, Sotheby’s, Christie’s, Shopee, Lazada…).'
                    )}
                  </li>
                  <li>
                    {check.unknownVars.length ? (
                      <span className="text-luna-danger">Biến không tồn tại: {check.unknownVars.map((v) => `{{${v}}}`).join(', ')}.</span>
                    ) : (
                      'Mọi biến đều hợp lệ.'
                    )}
                  </li>
                  {check.missingRequired.length > 0 && <li className="text-luna-warning">Chưa dùng biến bắt buộc: {check.missingRequired.map((v) => `{{${v}}}`).join(', ')}.</li>}
                </ul>
              </div>
            )}
          </section>
        ) : (
          <div className={`${adminCard} h-96 animate-pulse`} />
        )}

        <section aria-labelledby="preview-title" className={`${adminCard} flex min-w-0 flex-col gap-4 p-5`}>
          <div className="flex items-center justify-between gap-3">
            <h2 id="preview-title" className="flex items-center gap-2 text-base font-semibold text-luna-text">
              <span aria-hidden className="size-2 rounded-full bg-luna-primary" />
              Xem trước trực tiếp
            </h2>
            {activeTab === 'EMAIL' && hasEmail && (
              <div role="group" aria-label="Khổ màn hình" className="flex gap-1 rounded-lg bg-luna-bg p-1">
                {(
                  [
                    [false, 'desktop_windows', 'Desktop'],
                    [true, 'smartphone', 'Mobile'],
                  ] as const
                ).map(([m, icon, label]) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={mobile === m}
                    onClick={() => setMobile(m)}
                    className={`inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold ${mobile === m ? 'bg-luna-card text-luna-primary' : 'text-luna-body'}`}
                  >
                    <Icon name={icon} className="text-sm!" />
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {template && draft && (activeTab === 'EMAIL' && draft.email ? <EmailPreview template={template} email={draft.email} mobile={mobile} /> : <ShortPreview template={template} text={draft.short_text ?? ''} />)}
          <p className="text-xs text-luna-muted">Xem trước dùng giá trị mẫu của từng biến; biến không tồn tại được tô đỏ.</p>
        </section>
      </div>

      {template && (
        <section aria-labelledby="publish-title" className={`${adminCard} flex flex-col gap-4 border-luna-primary/20 p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="publish-title" className="flex items-center gap-2 text-lg font-semibold text-luna-text">
              <Icon name="verified_user" className="text-xl text-luna-primary" />
              Xuất bản phiên bản mới & ghi nhật ký audit
            </h2>
            <p className="text-xs text-luna-muted">
              {isDirty ? `Sẽ xuất bản thành v${(() => { const [a, b] = template.version.split('.').map(Number); return `${a}.${(b || 0) + 1}` })()}` : 'Chưa có thay đổi so với bản đã lưu'}
            </p>
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
            <div className="flex-1">
              <label htmlFor="tpl-reason" className="text-sm font-semibold text-luna-text">
                Lý do cập nhật <span className="text-luna-danger">*</span> <span className="text-xs font-normal text-luna-muted">(lưu vĩnh viễn trong nhật ký audit)</span>
              </label>
              <input
                id="tpl-reason"
                maxLength={300}
                value={reason}
                disabled={!isDirty}
                aria-invalid={Boolean(reasonError) || undefined}
                onChange={(e) => {
                  setReason(e.target.value)
                  if (e.target.value.trim().length >= 10) setReasonError(null)
                }}
                placeholder="Ví dụ: Cập nhật quy định thanh toán 24h và chuẩn hoá lời chúc mừng theo Điều lệ mới 2026."
                className={`${fieldCls} mt-1.5 h-11 disabled:opacity-50 ${reasonError ? 'border-luna-danger' : ''}`}
              />
              {reasonError && <p className="mt-1 text-xs text-luna-danger">{reasonError}</p>}
              <p className="mt-2 flex items-start gap-2 text-xs text-luna-warning">
                <Icon name="warning" className="text-sm!" />
                Xuất bản lưu phiên bản trong kho mẫu. Các luồng gửi tự động hiện chưa đọc kho mẫu; nội dung cũ được giữ trong lịch sử.
              </p>
            </div>
            <div className="flex gap-2 lg:pt-6">
              <button type="button" disabled={!isDirty || busy !== null} onClick={revert} className="inline-flex min-h-11 items-center rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text disabled:opacity-40">
                Huỷ thay đổi
              </button>
              <button type="button" disabled={!isDirty || blocking || busy !== null} onClick={() => void publish()} className="nx-gold inline-flex min-h-11 items-center gap-2 px-5 disabled:opacity-50">
                <Icon name="publish" className="text-lg" />
                {busy === 'publish' ? 'Đang xuất bản…' : 'Xuất bản phiên bản'}
              </button>
            </div>
          </div>
          {actionError && (
            <p role="alert" className="flex items-center gap-2 text-sm text-luna-danger">
              <Icon name="error" className="text-base" />
              {actionError}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
