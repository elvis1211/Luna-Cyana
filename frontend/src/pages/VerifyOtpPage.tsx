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
  const [info, setInfo] = useState(state?.justSent ? 'We sent a 6-digit code to your email.' : '')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useCooldown(state?.justSent ? OTP_COOLDOWN_SECONDS : 0)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!EMAIL_RE.test(email.trim())) return setError('Enter the email you registered with.')
    if (!/^\d{6}$/.test(otp)) return setError('Enter the 6-digit code.')
    setBusy(true)
    try {
      await authService.verifyOtp(email.trim(), otp)
      navigate('/login', { replace: true, state: { email: email.trim(), notice: 'Email verified. You can sign in now.' } })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onResend() {
    setError('')
    setInfo('')
    if (!EMAIL_RE.test(email.trim())) return setError('Enter the email you registered with.')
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
      title={<>One last step before you enter the saleroom.</>}
      body="Confirm your email address with the one-time code we just sent you."
      footnote="Secure & Confidential Platform"
    >
      <FormHeader eyebrow="VERIFY OTP" title="Verify Your Email" subtitle="Enter the 6-digit code sent to your inbox." />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label="EMAIL ADDRESS" icon="mail" name="user_mail" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="OTP CODE" icon="pin" name="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
        {info && <Alert kind="success">{info}</Alert>}
        {error && <Alert>{error}</Alert>}
        <SubmitButton busy={busy}>VERIFY</SubmitButton>
      </form>
      <p className="border-t border-zinc-800/40 pt-4 text-center text-xs text-stone-300">
        Didn&apos;t get the code?{' '}
        <button type="button" onClick={() => void onResend()} disabled={cooldown > 0} className="font-semibold text-amber-300 underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60">
          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
        </button>
      </p>
    </AuthLayout>
  )
}
