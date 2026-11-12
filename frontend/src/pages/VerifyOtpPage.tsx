import { useState } from 'react'
import type { FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { EMAIL_RE, OTP_COOLDOWN_SECONDS } from '../utils/constants'
import { useCooldown } from '../hooks/useCooldown'
import { Alert } from '../components/common/Alert'
import { Field } from '../components/common/Field'
import { SubmitButton } from '../components/common/SubmitButton'
import { FormHeader } from '../components/common/FormHeader'
import { AuthLayout } from '../components/layout/AuthLayout'
import { authService } from '../services/authService'
import { ApiError, getErrorMessage } from '../services/apiError'

export function VerifyOtpPage() {
  const navigate = useNavigate()
  const state = useLocation().state as { email?: string; justSent?: boolean } | null
  const [email, setEmail] = useState(state?.email ?? '')
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState(state?.justSent ? 'Chúng tôi đã gửi mã 6 số tới email của bạn.' : '')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useCooldown(state?.justSent ? OTP_COOLDOWN_SECONDS : 0)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!EMAIL_RE.test(email.trim())) return setError('Nhập email bạn đã dùng để đăng ký.')
    if (!/^\d{6}$/.test(otp)) return setError('Nhập mã 6 số.')
    setBusy(true)
    try {
      await authService.verifyOtp(email.trim(), otp)
      navigate('/login', { replace: true, state: { email: email.trim(), notice: 'Đã xác minh email. Bạn có thể đăng nhập.' } })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onResend() {
    setError('')
    setInfo('')
    if (!EMAIL_RE.test(email.trim())) return setError('Nhập email bạn đã dùng để đăng ký.')
    try {
      await authService.resendOtp(email.trim())
      setInfo('A new code has been sent.')
      setCooldown(OTP_COOLDOWN_SECONDS)
    } catch (err) {
      setError(getErrorMessage(err))
      if (err instanceof ApiError && err.status === 429) setCooldown(OTP_COOLDOWN_SECONDS)
    }
  }

  return (
    <AuthLayout
      badge="EMAIL VERIFICATION"
      title={<>Chỉ còn một bước nữa là vào sàn.</>}
      body="Confirm your email address with the one-time code we just sent you."
      footnote="Secure & Confidential Platform"
    >
      <FormHeader eyebrow="XÁC MINH OTP" title="Xác minh email" subtitle="Nhập mã 6 số đã gửi tới hộp thư của bạn." />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label="EMAIL" icon="mail" name="user_mail" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="MÃ OTP" icon="pin" name="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
        {info && <Alert kind="success">{info}</Alert>}
        {error && <Alert>{error}</Alert>}
        <SubmitButton busy={busy}>XÁC MINH</SubmitButton>
      </form>
      <p className="border-t border-zinc-800/40 pt-4 text-center text-xs text-stone-300">
        Didn&apos;t get the code?{' '}
        <button type="button" onClick={() => void onResend()} disabled={cooldown > 0} className="font-semibold text-amber-300 underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60">
          {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi lại OTP'}
        </button>
      </p>
    </AuthLayout>
  )
}
