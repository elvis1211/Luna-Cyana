import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { EMAIL_RE, OTP_COOLDOWN_SECONDS, PASSWORD_RE } from '../../utils/constants'
import { useCooldown } from '../../hooks/useCooldown'
import { authService } from '../../services/authService'
import { AuthAlert, AuthButton, AuthField, AuthHeading, AuthShell, OtpBoxes, PasswordChecklist, SecureNote } from '../../components/auth/AuthShell'
import { authErrorText, CUSTOMER_LOGIN, INTERNAL_LOGIN, isInvalidOtp, waitSecondsOf } from '../../components/auth/authData'
import type { AuthPortal } from '../../components/auth/authData'

/**
 * Quên mật khẩu qua mã OTP gửi email (POST /auth/forgot-password → /auth/reset-password).
 * portal="customer": khung I + I2. portal="internal": khung H + H4 của cổng nội bộ (cùng API,
 * backend chưa có luồng "gửi yêu cầu cho quản trị viên" nên dùng mã OTP như khách hàng).
 */
export function ForgotPasswordPage({ portal = 'customer' }: { portal?: AuthPortal }) {
  const navigate = useNavigate()
  const internal = portal === 'internal'
  const loginPath = internal ? INTERNAL_LOGIN : CUSTOMER_LOGIN
  const initialEmail = (useLocation().state as { email?: string } | null)?.email ?? ''

  const [step, setStep] = useState<'email' | 'reset'>('email')
  const [email, setEmail] = useState(initialEmail)
  const [otp, setOtp] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [errors, setErrors] = useState<{ email?: string; otp?: boolean; pw?: string; pw2?: string }>({})
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useCooldown(0)

  async function sendCode(e?: FormEvent) {
    e?.preventDefault()
    setError('')
    setInfo('')
    const mail = email.trim()
    if (!EMAIL_RE.test(mail)) return setErrors({ email: 'Nhập email hợp lệ.' })
    setErrors({})
    setBusy(true)
    try {
      await authService.forgotPassword(mail)
      setStep('reset')
      setOtp('')
      setCooldown(OTP_COOLDOWN_SECONDS)
      setInfo('Nếu email đã đăng ký, mã 6 số đã được gửi tới hộp thư.')
    } catch (err) {
      setError(authErrorText(err))
      const wait = waitSecondsOf(err)
      if (wait) setCooldown(wait)
    } finally {
      setBusy(false)
    }
  }

  async function onReset(e: FormEvent) {
    e.preventDefault()
    setError('')
    setInfo('')
    const errs = {
      otp: !/^\d{6}$/.test(otp) || undefined,
      pw: PASSWORD_RE.test(pw) ? undefined : 'Mật khẩu chưa đạt đủ các điều kiện bên dưới.',
      pw2: pw2 === pw ? undefined : 'Mật khẩu nhập lại không khớp.',
    }
    setErrors(errs)
    if (errs.otp) setError('Nhập đủ 6 chữ số của mã.')
    if (errs.otp || errs.pw || errs.pw2) return
    setBusy(true)
    try {
      await authService.resetPassword({ user_mail: email.trim(), otp, new_password: pw, confirm_password: pw2 })
      navigate(loginPath, { replace: true, state: { email: email.trim(), notice: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập.' } })
    } catch (err) {
      if (isInvalidOtp(err)) {
        setErrors({ otp: true })
        setError('Mã không đúng hoặc đã hết hiệu lực. Kiểm tra lại hoặc gửi mã mới.')
      } else setError(authErrorText(err))
    } finally {
      setBusy(false)
    }
  }

  const badge = internal ? { label: step === 'reset' ? 'Tạo mật khẩu' : 'Cổng nội bộ' } : undefined
  const backLink = (
    <div className="text-center text-[13px]">
      <Link to={loginPath} state={{ email: email.trim() }} className="text-luna-primary hover:underline">← Quay lại đăng nhập</Link>
    </div>
  )
  // Có lỗi ở bước nào thì cả khung (trăng + dòng bảo mật) chuyển sang đỏ
  const noteTone = errors.email || errors.otp || errors.pw || errors.pw2 || error ? 'blood' : 'silver'
  const note = internal ? (
    <SecureNote tone={noteTone}>Khu vực dành riêng cho nhân viên. Mọi yêu cầu đều được ghi nhật ký.</SecureNote>
  ) : (
    <SecureNote tone={noteTone}>Thông tin của bạn được mã hóa và bảo mật.</SecureNote>
  )

  if (step === 'email') {
    return (
      <AuthShell
        portal={portal}
        closeTo={loginPath}
        tone={errors.email || error ? 'blood' : 'silver'}
        badge={badge}
        onSubmit={sendCode}
        busy={busy}
        footer={
          <>
            <AuthButton busy={busy} busyLabel="Đang gửi mã…" disabled={cooldown > 0}>
              {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi mã xác nhận'}
            </AuthButton>
            {backLink}
            {note}
          </>
        }
      >
        <AuthHeading title="Quên mật khẩu">
          {internal
            ? 'Nhập email công việc, chúng tôi sẽ gửi mã xác nhận để bạn đặt mật khẩu mới.'
            : 'Nhập email đã đăng ký, chúng tôi sẽ gửi mã xác nhận để đặt lại mật khẩu.'}
        </AuthHeading>
        {error && <AuthAlert>{error}</AuthAlert>}
        <AuthField
          label={internal ? 'Email công việc' : 'Email'}
          required
          icon="mail"
          name="user_mail"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          autoFocus
        />
      </AuthShell>
    )
  }

  const tone = errors.otp || errors.pw || errors.pw2 || !!error ? 'blood' : 'silver'
  return (
    <AuthShell
      portal={portal}
      closeTo={loginPath}
      tone={tone}
      badge={badge}
      onSubmit={onReset}
      busy={busy}
      footer={
        <>
          <AuthButton busy={busy} busyLabel="Đang lưu…">{internal ? 'Lưu và tiếp tục' : 'Đặt lại mật khẩu'}</AuthButton>
          {backLink}
          {note}
        </>
      }
    >
      <AuthHeading title={internal ? 'Đặt mật khẩu mới' : 'Đặt lại mật khẩu'}>
        Nhập mã đã gửi đến <span className="font-medium text-white">{email.trim()}</span> và mật khẩu mới.
      </AuthHeading>
      {error && <AuthAlert>{error}</AuthAlert>}
      {info && !error && <AuthAlert tone="success">{info}</AuthAlert>}
      <div className="mb-1">
        <OtpBoxes compact value={otp} onChange={(v) => { setOtp(v); if (errors.otp) setErrors((x) => ({ ...x, otp: undefined })) }} error={!!errors.otp} autoFocus />
      </div>
      <div className="mb-3 text-center text-xs">
        {cooldown > 0 ? (
          <span className="text-luna-muted">Gửi lại mã sau <span className="luna-num">{cooldown}s</span></span>
        ) : (
          <button type="button" onClick={() => void sendCode()} disabled={busy} className="font-medium text-luna-primary hover:underline disabled:opacity-60">
            Chưa nhận được mã? Gửi lại
          </button>
        )}
      </div>
      <div className="flex flex-col gap-2.5">
        <AuthField compact label="Mật khẩu mới" icon="lock_reset" name="new_password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} error={errors.pw} />
        <AuthField compact label="Nhập lại mật khẩu mới" icon="lock_reset" name="confirm_password" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} error={errors.pw2} />
        <PasswordChecklist password={pw} />
      </div>
    </AuthShell>
  )
}
