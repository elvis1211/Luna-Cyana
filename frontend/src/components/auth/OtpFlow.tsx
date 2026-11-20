import { useState } from 'react'
import type { FormEvent } from 'react'
import { EMAIL_RE, OTP_COOLDOWN_SECONDS } from '../../utils/constants'
import { useCooldown } from '../../hooks/useCooldown'
import { authService } from '../../services/authService'
import { AuthAlert, AuthButton, AuthField, AuthHeading, AuthShell, OtpBoxes, SecureNote, StepBar } from './AuthShell'
import { authErrorText, CUSTOMER_LOGIN, isAlreadyVerified, isInvalidOtp, waitSecondsOf } from './authData'

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/**
 * Xác thực email bằng OTP (khung E, F, J của thiết kế):
 * - E: nhập 6 số, đếm ngược gửi lại mã.
 * - F: mã sai/hết hạn → trăng máu, ô đỏ, nút chính đổi thành "Gửi mã mới".
 * - J: đổi sang email khác đã đăng ký (chưa xác thực) để nhận mã.
 */
export function OtpFlow({
  email,
  onEmailChange,
  justSent = false,
  onVerified,
  onBack,
  backLabel = '← Quay lại',
  step,
}: {
  email: string
  onEmailChange: (email: string) => void
  justSent?: boolean
  onVerified: () => void
  onBack: () => void
  backLabel?: string
  /** Hiện "Bước x/y" khi nằm trong luồng đăng ký */
  step?: { current: number; total: number }
}) {
  const [mode, setMode] = useState<'enter' | 'change'>(email ? 'enter' : 'change')
  const [code, setCode] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useCooldown(justSent ? OTP_COOLDOWN_SECONDS : 0)
  const [newEmail, setNewEmail] = useState('')

  async function verify(otp: string) {
    if (busy) return
    setError('')
    setInfo('')
    if (!/^\d{6}$/.test(otp)) return setError('Nhập đủ 6 chữ số của mã.')
    setBusy(true)
    try {
      await authService.verifyOtp(email, otp)
      onVerified()
    } catch (err) {
      if (isAlreadyVerified(err)) return onVerified()
      if (isInvalidOtp(err)) setInvalid(true)
      else setError(authErrorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function resend(target = email): Promise<boolean> {
    setError('')
    setInfo('')
    setBusy(true)
    try {
      await authService.resendOtp(target)
      setCooldown(OTP_COOLDOWN_SECONDS)
      setInvalid(false)
      setCode('')
      setInfo(`Đã gửi mã mới tới ${target}.`)
      return true
    } catch (err) {
      if (isAlreadyVerified(err)) {
        onVerified()
        return false
      }
      setError(authErrorText(err))
      const wait = waitSecondsOf(err)
      if (wait) setCooldown(wait)
      return false
    } finally {
      setBusy(false)
    }
  }

  function onCodeChange(next: string) {
    setCode(next)
    if (invalid) setInvalid(false)
    if (next.length === 6 && !invalid) void verify(next) // đủ 6 số thì tự xác nhận
  }

  async function onSubmitChange(e: FormEvent) {
    e.preventDefault()
    const target = newEmail.trim()
    if (!EMAIL_RE.test(target)) return setError('Nhập email hợp lệ.')
    if (await resend(target)) {
      onEmailChange(target)
      setNewEmail('')
      setMode('enter')
    }
  }

  const stepAside = step && <span className="luna-num text-xs font-semibold text-luna-primary">Bước {step.current}/{step.total}</span>

  if (mode === 'change') {
    const first = !email
    return (
      <AuthShell
        portal="customer"
      closeTo={CUSTOMER_LOGIN}
        tone={error ? 'blood' : 'silver'}
        onSubmit={onSubmitChange}
        busy={busy}
        footer={
          <>
            <AuthButton busy={busy} busyLabel="Đang gửi mã…">{first ? 'Gửi mã xác thực' : 'Gửi mã đến email mới'}</AuthButton>
            <div className="text-center text-[13px]">
              <button type="button" onClick={first ? onBack : () => { setError(''); setMode('enter') }} className="text-luna-primary hover:underline">
                {first ? backLabel : '← Quay lại xác thực'}
              </button>
            </div>
            <SecureNote tone={error ? 'blood' : 'silver'}>Thông tin của bạn được mã hóa và bảo mật.</SecureNote>
          </>
        }
      >
        <AuthHeading title={first ? 'Xác thực email' : 'Đổi email'} aside={stepAside}>
          {first
            ? 'Nhập email bạn đã dùng để đăng ký, chúng tôi sẽ gửi mã 6 số để kích hoạt tài khoản.'
            : 'Nhận mã ở một email khác mà bạn đã đăng ký nhưng chưa xác thực.'}
        </AuthHeading>
        {!first && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-luna-primary/40 bg-luna-elevated p-3 text-luna-primary">
            <span className="material-symbols-outlined shrink-0 text-lg">mark_email_read</span>
            <span className="text-[13px] text-luna-body">Email hiện tại: <span className="font-medium text-white">{email}</span></span>
          </div>
        )}
        {error && <AuthAlert>{error}</AuthAlert>}
        <AuthField
          label={first ? 'Email' : 'Email mới'}
          icon="mail"
          name="user_mail"
          type="email"
          autoComplete="email"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          error={!!error}
          autoFocus
        />
      </AuthShell>
    )
  }

  const tone = invalid || !!error ? 'blood' : 'silver'
  return (
    <AuthShell
      portal="customer"
      closeTo={CUSTOMER_LOGIN}
      tone={tone}
      busy={busy}
      onSubmit={(e) => {
        e.preventDefault()
        if (invalid) void resend()
        else void verify(code)
      }}
      footer={
        <>
          {invalid ? (
            <AuthButton busy={busy} busyLabel="Đang gửi mã…" disabled={cooldown > 0}>
              {cooldown > 0 ? `Gửi mã mới sau ${mmss(cooldown)}` : 'Gửi mã mới'}
            </AuthButton>
          ) : (
            <AuthButton busy={busy} busyLabel="Đang xác nhận…">Xác nhận</AuthButton>
          )}
          <div className="flex items-center justify-between text-[13px] text-luna-muted">
            <button type="button" onClick={onBack} className="text-luna-primary hover:underline">{backLabel}</button>
            <button type="button" onClick={() => { setError(''); setInfo(''); setMode('change') }} className="hover:text-white hover:underline">
              Đổi email
            </button>
          </div>
          <SecureNote tone={tone}>Thông tin của bạn được mã hóa và bảo mật.</SecureNote>
        </>
      }
    >
      <AuthHeading title="Xác thực email" aside={stepAside}>
        Mã gồm 6 chữ số đã được gửi đến <span className="font-medium text-white">{email}</span>
      </AuthHeading>
      {step && <StepBar step={step.current} total={step.total} />}
      {invalid && <AuthAlert title="Mã OTP không hợp lệ">Mã không đúng hoặc đã hết hiệu lực.</AuthAlert>}
      {error && <AuthAlert>{error}</AuthAlert>}
      {info && <AuthAlert tone="success">{info}</AuthAlert>}
      <div className="mb-4">
        <OtpBoxes value={code} onChange={onCodeChange} error={invalid} disabled={busy} autoFocus />
      </div>
      {!invalid && (
        <div className="mb-3 text-center text-[13px] font-medium text-luna-primary">
          {cooldown > 0 ? (
            <>Gửi lại mã sau <span className="luna-num">{mmss(cooldown)}</span></>
          ) : (
            <button type="button" onClick={() => void resend()} disabled={busy} className="hover:underline disabled:opacity-60">
              Chưa nhận được mã? Gửi lại mã
            </button>
          )}
        </div>
      )}
      <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-center text-xs leading-relaxed text-luna-muted">
        {invalid
          ? 'Vui lòng yêu cầu mã xác thực mới hoặc kiểm tra lại hòm thư rác (Spam).'
          : 'Mỗi mã chỉ dùng được một lần. Gửi mã mới sẽ làm mã cũ hết hiệu lực.'}
      </p>
    </AuthShell>
  )
}
