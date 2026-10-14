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
    if (!EMAIL_RE.test(email.trim())) return setError('Enter a valid email address.')
    setBusy(true)
    try {
      await authService.forgotPassword(email.trim())
      setStep(2)
      setInfo('If the email exists, a 6-digit code has been sent.')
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
    if (!/^\d{6}$/.test(otp)) return setError('Enter the 6-digit code.')
    if (!PASSWORD_RE.test(pw)) return setError('Password needs 8+ chars with upper, lower, number and special character.')
    if (pw !== pw2) return setError('Passwords do not match.')
    setBusy(true)
    try {
      await authService.resetPassword({ user_mail: email.trim(), otp, new_password: pw, confirm_password: pw2 })
      navigate('/login', { replace: true, state: { email: email.trim(), notice: 'Password reset successful. Please sign in.' } })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      badge="ACCOUNT RECOVERY"
      title={<>Regain access to your collection.</>}
      body="We will email you a one-time code so you can choose a new password."
      footnote="Secure & Confidential Platform"
    >
      <FormHeader eyebrow="RESET PASSWORD" title="Reset Password" subtitle={step === 1 ? 'Enter your email to receive a one-time code.' : 'Enter the code and choose a new password.'} />
      {step === 1 ? (
        <form onSubmit={sendOtp} noValidate className="flex flex-col gap-4">
          <Field label="EMAIL ADDRESS" icon="mail" name="user_mail" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <Alert>{error}</Alert>}
          <SubmitButton busy={busy}>SEND CODE</SubmitButton>
        </form>
      ) : (
        <form onSubmit={onReset} noValidate className="flex flex-col gap-4">
          <Field label="OTP CODE" icon="pin" name="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
          <PasswordField label="NEW PASSWORD" name="new_password" autoComplete="new-password" placeholder="••••••••" value={pw} onChange={(e) => setPw(e.target.value)} />
          <PasswordField label="CONFIRM PASSWORD" name="confirm_password" autoComplete="new-password" placeholder="••••••••" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {info && <Alert kind="success">{info}</Alert>}
          {error && <Alert>{error}</Alert>}
          <SubmitButton busy={busy}>RESET PASSWORD</SubmitButton>
          <button type="button" onClick={() => void sendOtp()} disabled={cooldown > 0 || busy} className="text-center text-xs font-semibold text-amber-300 underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60">
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
        </form>
      )}
      <p className="border-t border-zinc-800/40 pt-4 text-center text-xs text-stone-300">
        Remembered it? <Link to="/login" className="font-semibold uppercase tracking-wide text-amber-300">SIGN IN →</Link>
      </p>
    </AuthLayout>
  )
}
