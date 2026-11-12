import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EMAIL_RE, PASSWORD_RE, OTP_COOLDOWN_SECONDS } from '../utils/constants'
import { useCooldown } from '../hooks/useCooldown'
import { Alert } from '../components/common/Alert'
import { Field } from '../components/common/Field'
import { PasswordField } from '../components/common/PasswordField'
import { SubmitButton } from '../components/common/SubmitButton'
import { FormHeader } from '../components/common/FormHeader'
import { AuthLayout } from '../components/layout/AuthLayout'
import { authService } from '../services/authService'
import { getErrorMessage } from '../services/apiError'

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<1 | 2>(1)
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useCooldown(0)

  async function sendOtp(e?: FormEvent) {
    e?.preventDefault()
    setError('')
    setInfo('')
    if (!EMAIL_RE.test(email.trim())) return setError('Nhập email hợp lệ.')
    setBusy(true)
    try {
      await authService.forgotPassword(email.trim())
      setStep(2)
      setInfo('Nếu email tồn tại, mã 6 số đã được gửi tới hộp thư.')
      setCooldown(OTP_COOLDOWN_SECONDS)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onReset(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!/^\d{6}$/.test(otp)) return setError('Nhập mã 6 số.')
    if (!PASSWORD_RE.test(pw)) return setError('Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.')
    if (pw !== pw2) return setError('Mật khẩu nhập lại không khớp.')
    setBusy(true)
    try {
      await authService.resetPassword({ user_mail: email.trim(), otp, new_password: pw, confirm_password: pw2 })
      navigate('/login', { replace: true, state: { email: email.trim(), notice: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập.' } })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      badge="ACCOUNT RECOVERY"
      title={<>Lấy lại quyền truy cập tài khoản.</>}
      body="We will email you a one-time code so you can choose a new password."
      footnote="Secure & Confidential Platform"
    >
      <FormHeader eyebrow="ĐẶT LẠI MẬT KHẨU" title="Đặt lại mật khẩu" subtitle={step === 1 ? 'Nhập email để nhận mã xác thực một lần.' : 'Nhập mã và đặt mật khẩu mới.'} />
      {step === 1 ? (
        <form onSubmit={sendOtp} noValidate className="flex flex-col gap-4">
          <Field label="EMAIL" icon="mail" name="user_mail" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <Alert>{error}</Alert>}
          <SubmitButton busy={busy}>GỬI MÃ</SubmitButton>
        </form>
      ) : (
        <form onSubmit={onReset} noValidate className="flex flex-col gap-4">
          <Field label="MÃ OTP" icon="pin" name="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
          <PasswordField label="MẬT KHẨU MỚI" name="new_password" autoComplete="new-password" placeholder="••••••••" value={pw} onChange={(e) => setPw(e.target.value)} />
          <PasswordField label="NHẬP LẠI MẬT KHẨU" name="confirm_password" autoComplete="new-password" placeholder="••••••••" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {info && <Alert kind="success">{info}</Alert>}
          {error && <Alert>{error}</Alert>}
          <SubmitButton busy={busy}>ĐẶT LẠI MẬT KHẨU</SubmitButton>
          <button type="button" onClick={() => void sendOtp()} disabled={cooldown > 0 || busy} className="text-center text-xs font-semibold text-amber-300 underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60">
            {cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã'}
          </button>
        </form>
      )}
      <p className="border-t border-zinc-800/40 pt-4 text-center text-xs text-stone-300">
        Remembered it? <Link to="/login" className="font-semibold uppercase tracking-wide text-amber-300">ĐĂNG NHẬP →</Link>
      </p>
    </AuthLayout>
  )
}
