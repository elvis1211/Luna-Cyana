import { useId, useRef, useState } from 'react'
import type { ClipboardEvent, FormEvent, KeyboardEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import logoImg from '../../assets/luna/logo.png'
import heroMoon from '../../assets/luna/hero-moon.jpg'
import { Icon } from '../common/Icon'
import { MOON_IMG, PASSWORD_RULES, PORTAL_ASIDE } from './authData'
import type { AuthPortal, MoonTone } from './authData'

/**
 * Khung đăng nhập Luna Cyana: thẻ 900px, cột trái ảnh trăng (bạc / máu), cột phải là nội dung.
 * `children` là phần trên của cột phải, `footer` là phần hành động dính đáy (nút, link, ghi chú bảo mật).
 * Truyền `onSubmit` thì cả cột phải là một <form> để nút submit trong `footer` hoạt động.
 */
export function AuthShell({
  portal,
  tone = 'silver',
  badge,
  onSubmit,
  busy = false,
  closeTo = '/',
  children,
  footer,
}: {
  portal: AuthPortal
  tone?: MoonTone
  /** Nút đóng (X) quay về đâu: trang chủ (mặc định) hoặc trang đăng nhập */
  closeTo?: string
  /** Nhãn góc phải (cổng nội bộ). Không có thì hiện nút đóng về trang chủ. */
  badge?: { label: string; tone?: 'cyan' | 'red' }
  onSubmit?: (e: FormEvent) => void
  busy?: boolean
  children: ReactNode
  footer: ReactNode
}) {
  const aside = PORTAL_ASIDE[portal]
  const blood = tone === 'blood'
  const body = (
    <>
      <div>
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Về trang chủ Luna Cyana">
            <img
              src={logoImg}
              alt=""
              className={`size-6 shrink-0 rounded-full object-cover ${blood ? 'shadow-[0_0_12px_rgba(255,108,108,0.5)]' : 'shadow-[0_0_12px_rgba(116,220,229,0.5)]'}`}
            />
            <span className="font-luna-display text-base font-semibold tracking-widest text-white">LUNA CYANA</span>
          </Link>
          {badge ? (
            <span
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${
                badge.tone === 'red' ? 'border-luna-danger/40 text-luna-danger' : 'border-luna-primary/40 text-luna-primary'
              }`}
            >
              {badge.label}
            </span>
          ) : (
            <Link
              to={closeTo}
              aria-label={closeTo === '/' ? 'Đóng, về trang chủ' : 'Đóng, về trang đăng nhập'}
              title={closeTo === '/' ? 'Về trang chủ' : 'Về trang đăng nhập'}
              className="flex size-8 items-center justify-center rounded-full text-luna-muted transition-colors hover:bg-white/10 hover:text-white"
            >
              <Icon name="close" className="text-xl" />
            </Link>
          )}
        </div>
        {children}
      </div>
      <div className="mt-6 flex flex-col gap-4">{footer}</div>
    </>
  )
  const panelCls = 'relative z-10 flex flex-1 flex-col justify-between bg-luna-bg p-6 sm:p-8'

  return (
    <div className="luna relative flex min-h-svh items-center justify-center overflow-hidden bg-luna-bg px-4 py-8 sm:p-8">
      {/* Nền: ảnh trăng mờ phía sau thẻ */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <img src={heroMoon} alt="" className="size-full scale-110 object-cover opacity-25 blur-2xl" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(1_21_36/0.35),#011524_75%)]" />
      </div>

      <div className="relative flex w-full max-w-[900px] flex-col overflow-hidden rounded-[1.25rem] border border-white/[0.08] bg-luna-bg shadow-[0_24px_64px_rgba(1,10,17,0.85)] md:min-h-[580px] md:flex-row">
        <aside className="relative flex h-44 shrink-0 flex-col justify-end overflow-hidden p-6 md:h-auto md:w-[380px] md:p-7">
          <div className="absolute inset-0" aria-hidden="true">
            <img key={tone} src={MOON_IMG[tone]} alt="" className="size-full scale-105 object-cover object-center" />
            <div className="absolute inset-0 bg-linear-to-t from-luna-bg via-luna-bg/70 to-luna-bg/20" />
          </div>
          <div className="relative">
            <h3 className="text-[21px] font-semibold tracking-wide text-white">{aside.title}</h3>
            <p className="mt-1.5 hidden text-[13px] leading-relaxed text-luna-muted md:block">{aside.body}</p>
            <ul className="mt-5 hidden flex-col gap-2 border-t border-white/10 pt-4 md:flex">
              {aside.points.map((p) => (
                <li key={p} className="flex items-center gap-2.5 text-[13px] text-luna-body">
                  <span className={`size-1.5 shrink-0 rounded-sm ${blood ? 'bg-luna-danger' : 'bg-luna-primary'}`} aria-hidden="true" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {onSubmit ? (
          <form onSubmit={onSubmit} noValidate aria-busy={busy} className={panelCls}>
            {body}
          </form>
        ) : (
          <section className={panelCls}>{body}</section>
        )}
      </div>
    </div>
  )
}

/** Tiêu đề + mô tả của cột phải. `aside` (vd. "Bước 1/3") nằm cùng hàng tiêu đề. */
export function AuthHeading({ title, aside, children }: { title: string; aside?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-white">{title}</h2>
        {aside}
      </div>
      {children && <p className="mt-1 text-[13px] leading-relaxed text-luna-muted">{children}</p>}
    </div>
  )
}

/** Thanh tiến trình các bước đăng ký. */
export function StepBar({ step, total }: { step: number; total: number }) {
  return (
    <div className="-mt-3 mb-4 h-1 w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step}>
      <div className="h-full w-full rounded-full bg-luna-primary transition-transform duration-300 ease-luna-out" style={{ transform: `translateX(${(step / total) * 100 - 100}%)` }} />
    </div>
  )
}

// Ô nhập trang đăng nhập / đăng ký: nền trắng; lớp luna-auth-field giữ nền trắng cả khi Chrome tự điền tài khoản đề xuất (index.css)
const inputBase =
  'luna-auth-field w-full rounded-xl bg-luna-field text-luna-input-ink placeholder:text-luna-input-ink/40 transition-all focus:outline-none disabled:cursor-not-allowed'
const inputState = (error: boolean) =>
  error
    ? 'border-[1.5px] border-luna-danger'
    : 'border-2 border-transparent focus:border-luna-primary focus:shadow-[0_0_0_3px_rgba(116,220,229,0.25)]'

/** Ô nhập nền sáng của thiết kế. type="password" tự có nút hiện/ẩn. */
export function AuthField({
  label,
  icon,
  error,
  hint,
  compact = false,
  type = 'text',
  ...rest
}: {
  label: string
  icon?: string
  /** true: chỉ tô đỏ; chuỗi: tô đỏ + hiện câu lỗi dưới ô */
  error?: string | boolean
  hint?: ReactNode
  compact?: boolean
  type?: string
  name: string
  value: string
  onChange: (e: { target: { value: string } }) => void
  placeholder?: string
  autoComplete?: string
  inputMode?: 'text' | 'email' | 'numeric' | 'tel'
  maxLength?: number
  max?: string
  disabled?: boolean
  autoFocus?: boolean
  required?: boolean
}) {
  const id = useId()
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  const bad = !!error
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={`font-medium uppercase tracking-wider ${compact ? 'text-[11px]' : 'text-xs'} ${bad ? 'text-luna-danger' : 'text-luna-body'}`}>
          {label}
          {rest.required && <span className="text-luna-danger"> *</span>}
        </label>
        {hint && <span className="text-[10px] text-luna-muted">{hint}</span>}
      </div>
      <div className="relative flex items-center">
        {icon && (
          <Icon name={icon} className={`pointer-events-none absolute left-3.5 text-lg ${bad ? 'text-luna-danger' : 'text-luna-on-primary/60'}`} />
        )}
        <input
          id={id}
          type={isPw && show ? 'text' : type}
          aria-invalid={bad}
          aria-describedby={typeof error === 'string' ? `${id}-err` : undefined}
          className={`${inputBase} ${inputState(bad)} ${compact ? 'h-10 text-[13px]' : 'h-11 text-sm'} ${icon ? 'pl-10' : 'pl-3'} ${isPw ? 'pr-10' : 'pr-4'}`}
          {...rest}
        />
        {isPw && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            className={`absolute right-3 flex ${bad ? 'text-luna-danger' : 'text-luna-on-primary/60 hover:text-luna-on-primary'}`}
          >
            <Icon name={show ? 'visibility_off' : 'visibility'} className="text-lg" />
          </button>
        )}
      </div>
      {typeof error === 'string' && error && (
        <p id={`${id}-err`} className="text-xs text-luna-danger">{error}</p>
      )}
    </div>
  )
}

/** Ô chọn cùng kiểu với AuthField. */
export function AuthSelect({
  label,
  error,
  children,
  ...rest
}: {
  label: string
  error?: string
  name: string
  value: string
  onChange: (e: { target: { value: string } }) => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={`text-[11px] font-medium uppercase tracking-wider ${error ? 'text-luna-danger' : 'text-luna-body'}`}>
        {label}
      </label>
      <div className="relative">
        <select id={id} aria-invalid={!!error} className={`${inputBase} ${inputState(!!error)} h-10 appearance-none pl-3 pr-9 text-[13px]`} {...rest}>
          {children}
        </select>
        <Icon name="expand_more" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-lg text-luna-on-primary/60" />
      </div>
      {error && <p className="text-xs text-luna-danger">{error}</p>}
    </div>
  )
}

function Spinner() {
  return (
    <svg className="size-5 motion-safe:animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

/** Nút viên thuốc. busy: hiện spinner + busyLabel và khoá nút. */
export function AuthButton({
  children,
  busy = false,
  busyLabel,
  variant = 'primary',
  type = 'submit',
  icon,
  disabled,
  onClick,
}: {
  children: ReactNode
  busy?: boolean
  busyLabel?: string
  variant?: 'primary' | 'outline'
  type?: 'submit' | 'button'
  icon?: string
  disabled?: boolean
  onClick?: () => void
}) {
  const cls =
    variant === 'primary'
      ? 'bg-luna-primary text-luna-on-primary shadow-md hover:opacity-95'
      : 'border-2 border-luna-primary text-luna-primary hover:bg-luna-primary/10'
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy || disabled}
      className={`flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold uppercase tracking-wider transition-all disabled:cursor-not-allowed disabled:opacity-60 ${busy ? 'cursor-wait disabled:opacity-100' : ''} ${cls}`}
    >
      {busy ? <Spinner /> : icon && <Icon name={icon} className="text-lg" />}
      <span>{busy && busyLabel ? busyLabel : children}</span>
    </button>
  )
}

const ALERT_TONE = {
  error: { box: 'border-luna-danger/40 bg-luna-danger-fill text-luna-danger', icon: 'error' },
  info: { box: 'border-luna-primary/40 bg-luna-elevated text-luna-primary', icon: 'info' },
  success: { box: 'border-luna-primary/40 bg-luna-elevated text-luna-primary', icon: 'check_circle' },
  warn: { box: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary-soft', icon: 'warning' },
} as const

/** Hộp thông báo: tiêu đề đậm + mô tả. */
export function AuthAlert({
  tone = 'error',
  title,
  icon,
  children,
  large = false,
}: {
  tone?: keyof typeof ALERT_TONE
  title?: string
  icon?: string
  children?: ReactNode
  large?: boolean
}) {
  const t = ALERT_TONE[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`mb-5 flex items-start gap-2.5 rounded-xl border ${large ? 'gap-3 p-4' : 'p-3'} ${t.box}`}>
      <Icon name={icon ?? t.icon} className={`mt-0.5 shrink-0 ${large ? 'text-2xl' : 'text-lg'}`} />
      <div className="flex flex-col">
        {title && <span className="text-sm font-semibold">{title}</span>}
        {children && <span className={`mt-0.5 text-xs leading-relaxed ${tone === 'error' ? 'text-luna-danger/90' : 'text-luna-body'}`}>{children}</span>}
      </div>
    </div>
  )
}

/** Dòng ghi chú bảo mật ở đáy thẻ. */
export function SecureNote({ tone = 'silver', children, icon = 'shield', aside }: { tone?: MoonTone; children: ReactNode; icon?: string; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-white/5 pt-2 text-xs text-luna-muted">
      <span className={`flex items-center gap-1.5 ${aside ? '' : 'mx-auto'}`}>
        <Icon name={icon} className={`text-[15px] ${tone === 'blood' ? 'text-luna-danger' : 'text-luna-primary'}`} />
        <span className={tone === 'blood' ? 'text-luna-danger' : undefined}>{children}</span>
      </span>
      {aside}
    </div>
  )
}

/** 6 ô OTP: tự nhảy ô, Backspace lùi ô, dán cả mã 6 số. */
export function OtpBoxes({
  value,
  onChange,
  error = false,
  compact = false,
  disabled = false,
  autoFocus = false,
}: {
  value: string
  onChange: (code: string) => void
  error?: boolean
  compact?: boolean
  disabled?: boolean
  autoFocus?: boolean
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '')
  const focus = (i: number) => refs.current[Math.max(0, Math.min(5, i))]?.focus()

  // Mã luôn điền liền mạch từ trái sang: gõ ở ô i thì thay từ ô i trở đi
  const onInput = (i: number, raw: string) => {
    const only = raw.replace(/\D/g, '')
    const next = (value.slice(0, i) + only).slice(0, 6)
    onChange(next)
    focus(only ? next.length : i)
  }

  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      e.preventDefault()
      onChange(value.slice(0, i - 1))
      focus(i - 1)
    } else if (e.key === 'ArrowLeft') focus(i - 1)
    else if (e.key === 'ArrowRight') focus(Math.min(i + 1, value.length))
  }

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const code = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!code) return
    e.preventDefault()
    onChange(code)
    focus(code.length)
  }

  return (
    <div className={`mx-auto flex w-full items-center justify-between ${compact ? 'max-w-xs gap-1.5' : 'max-w-sm gap-1.5 sm:gap-2'}`} role="group" aria-label="Mã OTP 6 số">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el }}
          value={d}
          onChange={(e) => onInput(i, e.target.value)}
          onKeyDown={(e) => onKey(i, e)}
          onPaste={onPaste}
          onFocus={(e) => (i > value.length ? focus(value.length) : e.target.select())}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Số thứ ${i + 1}`}
          aria-invalid={error}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          maxLength={6}
          className={`luna-num w-full min-w-0 text-center font-bold ${compact ? 'h-11 max-w-10 rounded-lg text-lg' : 'h-14 max-w-12 rounded-xl text-[22px]'} ${inputBase} ${
            error ? 'border-[1.5px] border-luna-danger text-luna-danger' : 'border-2 border-transparent focus:border-luna-primary focus:shadow-[0_0_0_3px_rgba(116,220,229,0.25)]'
          }`}
        />
      ))}
    </div>
  )
}

/** Danh sách điều kiện mật khẩu, tick xanh khi đạt. */
export function PasswordChecklist({ password }: { password: string }) {
  return (
    <ul className="space-y-1 rounded-xl border border-white/10 bg-white/5 p-2.5 text-[11px]" aria-label="Điều kiện mật khẩu">
      {PASSWORD_RULES.map((r) => {
        const ok = r.ok(password)
        return (
          <li key={r.label} className={`flex items-center gap-2 ${ok ? 'text-luna-primary' : 'text-luna-muted'}`}>
            <Icon name={ok ? 'check_circle' : 'radio_button_unchecked'} className="text-sm" />
            <span>{r.label}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** Thanh "Đang chuyển…" có phần trăm. */
export function RedirectProgress({ label, pct }: { label: string; pct: number }) {
  return (
    <div className="w-full space-y-1.5">
      <div className="flex justify-between text-xs text-luna-primary">
        <span>{label}</span>
        <span className="luna-num font-semibold">{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div className="h-full w-full rounded-full bg-luna-primary transition-transform duration-100 ease-linear" style={{ transform: `translateX(${pct - 100}%)` }} />
      </div>
    </div>
  )
}

/** Biểu tượng tròn dấu tick cho màn thành công. */
export function SuccessMark({ icon = 'check' }: { icon?: string }) {
  return (
    <div className="mb-3 flex size-14 items-center justify-center rounded-full border border-luna-primary bg-luna-primary/10 text-luna-primary shadow-[0_0_20px_rgba(116,220,229,0.35)]">
      <Icon name={icon} className="text-3xl" />
    </div>
  )
}
