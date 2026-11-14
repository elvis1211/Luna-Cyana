import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Notice } from '../components/admin/staffAdminUi'
import { adminCard, formatViDate } from '../components/admin/staffAdminConfig'
import { EmailPreview, ShortPreview } from '../components/admin/TemplatePreview'
import { getErrorMessage } from '../services/apiError'
import { notificationTemplateService } from '../services/notificationTemplateService'
import type { EmailContent, NotificationTemplate, TemplateChannel } from '../types/notificationTemplate'
import { checkTemplate } from '../utils/templateMarkdown'

type Draft = { email: EmailContent | null; short_text: string | null }
type FieldKey = 'subject' | 'body' | 'cta' | 'short'

const CHANNEL_LABEL: Record<TemplateChannel, string> = { EMAIL: 'Email', SMS: 'SMS', PUSH: 'Push' }
const AUDIENCE: Record<NotificationTemplate['audience'], string> = { BUYER: 'Người mua', SELLER: 'Người bán', STAFF: 'Nhân viên', USER: 'Mọi người dùng' }
const SUBJECT_MAX = 120
const SMS_MAX = 160

const toDraft = (t: NotificationTemplate): Draft => ({ email: t.email ? { ...t.email } : null, short_text: t.short_text })
const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b)

const fieldCls =
  'w-full rounded-lg border border-stone-700 bg-[#03111c] px-3 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-300 focus:outline-none'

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
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-stone-500" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm mẫu thông báo" placeholder="Tìm mẫu thông báo…" className={`${fieldCls} h-10 pl-9`} />
      </div>
      <div role="tablist" aria-label="Kênh" className="grid grid-cols-3 gap-1 rounded-lg bg-[#03111c] p-1">
        {(
          [
            ['ALL', 'Tất cả'],
            ['EMAIL', 'Email'],
            ['SHORT', 'SMS/Push'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            onClick={() => setFilter(id)}
            className={`min-h-9 rounded-md px-1 text-xs font-semibold ${filter === id ? 'bg-[#0a2537] text-amber-300' : 'text-stone-300 hover:text-stone-50'}`}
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
                className={`flex w-full flex-col gap-1.5 rounded-xl border p-3 text-left transition ${active ? 'border-amber-300/50 bg-amber-300/10' : 'border-transparent hover:bg-white/[0.03]'}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-semibold ${active ? 'text-amber-300' : 'text-stone-50'}`}>{t.name}</span>
                  <span
                    aria-label={dirty.has(t.key) ? 'Có thay đổi chưa xuất bản' : 'Đang dùng'}
                    title={dirty.has(t.key) ? 'Có thay đổi chưa xuất bản' : 'Đang dùng'}
                    className={`size-2 shrink-0 rounded-full ${dirty.has(t.key) ? 'bg-orange-400' : 'bg-amber-300'}`}
                  />
                </span>
                <span className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded bg-[#0a2537] px-1.5 py-0.5 font-mono text-stone-200">{t.channels.map((c) => CHANNEL_LABEL[c]).join(' & ')}</span>
                  <span className="font-mono text-stone-400">v{t.version} · {formatViDate(t.updated_at)}</span>
                </span>
                <span className="text-[11px] text-stone-400">Bởi: {t.updated_by}</span>
              </button>
            </li>
          )
        })}
        {rows?.length === 0 && <li className="py-6 text-center text-sm text-stone-400">Không có mẫu nào.</li>}
      </ul>
    </section>
  )
}

/** Quản lý nội dung email, SMS, Push gửi tự động; kiểm tra biến và thương hiệu; xuất bản có lý do và audit. */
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
        setTemplates(d.templates)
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
      setTemplates((list) => list?.map((t) => (t.key === saved.key ? saved : t)) ?? list)
      setDrafts((all) => {
        const next = { ...all }
        delete next[saved.key]
        return next
      })
      setReason('')
      setNotice(`Đã xuất bản "${saved.name}" phiên bản v${saved.version}. Các thông báo gửi đi từ bây giờ dùng nội dung mới.`)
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

  const toolBtn = 'grid size-8 place-items-center rounded-md text-stone-300 hover:bg-white/5 hover:text-amber-300'

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h1 className="bm-ui-title text-[2rem] text-stone-50 sm:text-[2.5rem]">Mẫu email & thông báo</h1>
          <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.1em] text-amber-300">
            <span aria-hidden className="size-1.5 rounded-full bg-amber-300" /> Thông báo tự động theo sự kiện
          </p>
          <p className="mt-2 max-w-3xl text-base text-stone-300">
            Quản lý nội dung email, SMS và Push gửi tự động tới người mua, người bán và nhân viên. Có kiểm tra thương hiệu BLUEMOON và lưu vết nhật ký audit cho mỗi lần xuất bản.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!isDirty}
            onClick={revert}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-[#0a2537] px-4 text-sm font-semibold text-stone-100 hover:text-amber-300 disabled:opacity-40"
          >
            <Icon name="history" className="text-lg" />
            Khôi phục bản đang dùng
          </button>
          <button
            type="button"
            disabled={!template || blocking || busy !== null}
            onClick={() => void sendTest()}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-[#0a2537] px-4 text-sm font-semibold text-stone-100 hover:text-amber-300 disabled:opacity-40"
          >
            <Icon name="send" className="text-lg" />
            {busy === 'test' ? 'Đang gửi…' : 'Gửi thử cho tôi'}
          </button>
        </div>
      </header>

      <Notice message={notice} onClose={() => setNotice(null)} />
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/40 bg-red-900/70 px-4 py-3 text-sm text-red-300">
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
                <p className="text-xs text-stone-400">
                  {AUDIENCE[template.audience]} · {template.trigger}
                </p>
                <h2 id="editor-title" className="mt-1 text-xl font-bold text-stone-50">{template.name}</h2>
              </div>
              <span className={`shrink-0 rounded-md border px-2 py-1 font-mono text-xs ${isDirty ? 'border-orange-400/40 text-orange-300' : 'border-amber-300/30 text-amber-300'}`}>
                v{template.version} · {isDirty ? 'Đang sửa' : 'Đang dùng'}
              </span>
            </div>

            {hasEmail && hasShort && (
              <div role="tablist" aria-label="Kênh soạn" className="grid grid-cols-2 gap-1 rounded-lg bg-[#03111c] p-1">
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
                    className={`min-h-9 rounded-md text-sm font-semibold ${activeTab === id ? 'bg-[#0a2537] text-amber-300' : 'text-stone-300'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div>
              <p className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.08em] text-stone-300">
                Chèn biến dữ liệu
                <span className="font-normal normal-case tracking-normal text-stone-400">Bấm để chèn vào ô đang soạn</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 rounded-lg bg-[#03111c] p-2">
                {template.variables.map((v) => (
                  <button
                    key={v.name}
                    type="button"
                    title={`${v.label} · mẫu: ${v.sample}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insert(`{{${v.name}}}`, '', activeTab === 'SHORT' ? 'short' : focused.current === 'short' ? 'body' : focused.current)}
                    className={`rounded border px-2 py-1 font-mono text-xs transition hover:border-amber-300/60 hover:text-amber-300 ${
                      v.required ? 'border-amber-300/30 text-stone-100' : 'border-white/10 text-stone-300'
                    }`}
                  >
                    {`{{${v.name}}}`}
                    {v.required && <span className="text-amber-300">*</span>}
                  </button>
                ))}
              </div>
            </div>

            {activeTab === 'EMAIL' && draft.email ? (
              <>
                <div>
                  <label htmlFor="tpl-subject" className="flex justify-between text-xs font-semibold uppercase tracking-[0.08em] text-stone-300">
                    <span>Tiêu đề email <span className="text-red-400">*</span></span>
                    <span className={`font-mono normal-case ${draft.email.subject.length > SUBJECT_MAX ? 'text-red-300' : 'text-stone-400'}`}>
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
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-300">
                    Nội dung email <span className="font-normal normal-case tracking-normal text-stone-400">(Markdown rút gọn · <code>!!</code> khối nổi bật · <code>!&gt;</code> cảnh báo)</span>
                  </p>
                  <div className="mt-1.5 overflow-hidden rounded-lg border border-stone-700 focus-within:border-amber-300">
                    <div role="toolbar" aria-label="Định dạng" className="flex flex-wrap gap-0.5 border-b border-white/5 bg-[#061b2a] p-1">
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
                      className="block w-full resize-y bg-[#03111c] px-3 py-3 font-mono text-[13px] leading-6 text-stone-100 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="tpl-cta" className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-300">
                    Nút hành động <span className="font-normal normal-case tracking-normal text-stone-400">(để trống nếu không cần)</span>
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
                <label htmlFor="tpl-short" className="flex justify-between text-xs font-semibold uppercase tracking-[0.08em] text-stone-300">
                  <span>Nội dung SMS / Push <span className="text-red-400">*</span></span>
                  {check?.smsLength !== null && check?.smsLength !== undefined && (
                    <span className={`font-mono normal-case ${check.smsLength > SMS_MAX ? 'text-orange-300' : 'text-stone-400'}`}>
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
                {template.channels.includes('SMS') && <p className="mt-1 text-xs text-stone-400">SMS nên viết không dấu; quá {SMS_MAX} ký tự sẽ bị tách thành nhiều tin.</p>}
              </div>
            )}

            {check && (
              <div
                className={`rounded-xl border p-4 text-sm ${
                  blocking ? 'border-red-400/40 bg-red-900/30' : check.missingRequired.length ? 'border-orange-400/40 bg-orange-400/[0.06]' : 'border-amber-300/30 bg-amber-300/[0.04]'
                }`}
              >
                <p className={`flex items-center gap-2 font-semibold ${blocking ? 'text-red-300' : 'text-amber-300'}`}>
                  <Icon name={blocking ? 'gpp_bad' : 'verified'} className="text-lg" />
                  Kiểm tra nội dung: {blocking ? 'Không hợp lệ' : 'Hợp lệ'}
                </p>
                <ul className="mt-2 space-y-1 text-xs leading-5 text-stone-300">
                  <li>
                    {check.brands.length ? (
                      <span className="text-red-300">Có tên thương hiệu khác: {check.brands.join(', ')}. Xoá trước khi xuất bản.</span>
                    ) : (
                      'Không có tên thương hiệu khác (eBay, Sotheby’s, Christie’s, Shopee, Lazada…).'
                    )}
                  </li>
                  <li>
                    {check.unknownVars.length ? (
                      <span className="text-red-300">Biến không tồn tại: {check.unknownVars.map((v) => `{{${v}}}`).join(', ')}.</span>
                    ) : (
                      'Mọi biến đều hợp lệ.'
                    )}
                  </li>
                  {check.missingRequired.length > 0 && <li className="text-orange-300">Chưa dùng biến bắt buộc: {check.missingRequired.map((v) => `{{${v}}}`).join(', ')}.</li>}
                </ul>
              </div>
            )}
          </section>
        ) : (
          <div className={`${adminCard} h-96 animate-pulse`} />
        )}

        <section aria-labelledby="preview-title" className={`${adminCard} flex min-w-0 flex-col gap-4 p-5`}>
          <div className="flex items-center justify-between gap-3">
            <h2 id="preview-title" className="flex items-center gap-2 text-base font-bold text-stone-50">
              <span aria-hidden className="size-2 rounded-full bg-amber-300" />
              Xem trước trực tiếp
            </h2>
            {activeTab === 'EMAIL' && hasEmail && (
              <div role="group" aria-label="Khổ màn hình" className="flex gap-1 rounded-lg bg-[#03111c] p-1">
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
                    className={`inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold ${mobile === m ? 'bg-[#0a2537] text-amber-300' : 'text-stone-300'}`}
                  >
                    <Icon name={icon} className="text-sm!" />
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {template && draft && (activeTab === 'EMAIL' && draft.email ? <EmailPreview template={template} email={draft.email} mobile={mobile} /> : <ShortPreview template={template} text={draft.short_text ?? ''} />)}
          <p className="text-xs text-stone-400">Xem trước dùng giá trị mẫu của từng biến; biến không tồn tại được tô đỏ.</p>
        </section>
      </div>

      {template && (
        <section aria-labelledby="publish-title" className={`${adminCard} flex flex-col gap-4 border-amber-300/20 p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="publish-title" className="flex items-center gap-2 text-lg font-bold text-stone-50">
              <Icon name="verified_user" className="text-xl text-amber-300" />
              Xuất bản phiên bản mới & ghi nhật ký audit
            </h2>
            <p className="text-xs text-stone-400">
              {isDirty ? `Sẽ xuất bản thành v${(() => { const [a, b] = template.version.split('.').map(Number); return `${a}.${(b || 0) + 1}` })()}` : 'Chưa có thay đổi so với bản đang dùng'}
            </p>
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
            <div className="flex-1">
              <label htmlFor="tpl-reason" className="text-sm font-semibold text-stone-100">
                Lý do cập nhật <span className="text-red-400">*</span> <span className="text-xs font-normal text-stone-400">(lưu vĩnh viễn trong nhật ký audit)</span>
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
                className={`${fieldCls} mt-1.5 h-11 disabled:opacity-50 ${reasonError ? 'border-red-400' : ''}`}
              />
              {reasonError && <p className="mt-1 text-xs text-red-300">{reasonError}</p>}
              <p className="mt-2 flex items-start gap-2 text-xs text-orange-300">
                <Icon name="warning" className="text-sm!" />
                Thay đổi áp dụng ngay cho các thông báo gửi đi sau thời điểm xuất bản; nội dung cũ vẫn được lưu trong lịch sử.
              </p>
            </div>
            <div className="flex gap-2 lg:pt-6">
              <button type="button" disabled={!isDirty || busy !== null} onClick={revert} className="inline-flex min-h-11 items-center rounded-lg border border-white/10 bg-[#0a2537] px-4 text-sm font-semibold text-stone-100 disabled:opacity-40">
                Huỷ thay đổi
              </button>
              <button type="button" disabled={!isDirty || blocking || busy !== null} onClick={() => void publish()} className="nx-gold inline-flex min-h-11 items-center gap-2 px-5 disabled:opacity-50">
                <Icon name="publish" className="text-lg" />
                {busy === 'publish' ? 'Đang xuất bản…' : 'Xuất bản phiên bản'}
              </button>
            </div>
          </div>
          {actionError && (
            <p role="alert" className="flex items-center gap-2 text-sm text-red-300">
              <Icon name="error" className="text-base" />
              {actionError}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
