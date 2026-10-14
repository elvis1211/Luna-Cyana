import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BRAND, EMAIL_RE, PHONE_RE, PASSWORD_RE } from '../utils/constants'
import { labelCls, inputCls } from '../utils/styles'
import { Icon } from '../components/common/Icon'
import { Alert } from '../components/common/Alert'
import { Field } from '../components/common/Field'
import { PasswordField } from '../components/common/PasswordField'
import { SubmitButton } from '../components/common/SubmitButton'
import { FormHeader } from '../components/common/FormHeader'
import { AuthLayout } from '../components/layout/AuthLayout'
import { authService } from '../services/authService'
import { getErrorMessage } from '../services/apiError'
import type { Gender } from '../types/auth'

interface RegisterForm {
  user_name: string
  user_mail: string
  phone_number: string
  gender: Gender | ''
  date_of_birth: string
  password: string
  confirm_password: string
}

function validateRegister(f: RegisterForm, agree: boolean): Partial<Record<keyof RegisterForm | 'agree', string>> {
  const e: Partial<Record<keyof RegisterForm | 'agree', string>> = {}
  if (f.user_name.trim().length < 3) e.user_name = 'Username must be at least 3 characters.'
  if (!EMAIL_RE.test(f.user_mail.trim())) e.user_mail = 'Enter a valid email address.'
  if (!PHONE_RE.test(f.phone_number.trim())) e.phone_number = 'Enter a valid phone number (e.g. 0901234567).'
  if (!f.gender) e.gender = 'Select a gender.'
  if (!f.date_of_birth) e.date_of_birth = 'Select your birth date.'
  else if (new Date(f.date_of_birth) > new Date()) e.date_of_birth = 'Birth date cannot be in the future.'
  if (!PASSWORD_RE.test(f.password)) e.password = 'Min 8 chars with upper, lower, number and special character.'
  if (f.confirm_password !== f.password) e.confirm_password = 'Passwords do not match.'
  if (!agree) e.agree = 'You must accept the Terms of Service and Privacy Policy.'
  return e
}

export function RegisterPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState<RegisterForm>({
    user_name: '', user_mail: '', phone_number: '', gender: '', date_of_birth: '', password: '', confirm_password: '',
  })
  const [agree, setAgree] = useState(false)
  const [errors, setErrors] = useState<ReturnType<typeof validateRegister>>({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (k: keyof RegisterForm) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setServerError('')
    const v = validateRegister(form, agree)
    setErrors(v)
    if (Object.keys(v).length > 0) return
    setBusy(true)
    try {
      await authService.register({
        user_name: form.user_name.trim(),
        user_mail: form.user_mail.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
        phone_number: form.phone_number.trim(),
        gender: form.gender as Gender,
        date_of_birth: form.date_of_birth,
      })
      navigate('/verify-otp', { state: { email: form.user_mail.trim(), justSent: true } })
    } catch (err) {
      setServerError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      badge="CREATE ACCOUNT"
      title={<>Enter the World of Extraordinary Art &amp; Horology</>}
      body="A seamless, trusted gateway for discerning collectors, institutions, and connoisseurs worldwide."
      footnote="Secure & Confidential Platform"
    >
      <FormHeader eyebrow="CREATE ACCOUNT" title="Begin Your Journey" subtitle="Register to discover and acquire premier luxury masterpieces." />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label="USERNAME" icon="person" name="user_name" autoComplete="username" placeholder="e.g. sterling_collector" value={form.user_name} onChange={set('user_name')} error={errors.user_name} />
        <Field label="EMAIL ADDRESS" icon="mail" name="user_mail" type="email" autoComplete="email" placeholder="name@example.com" value={form.user_mail} onChange={set('user_mail')} error={errors.user_mail} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="PHONE NUMBER" icon="call" name="phone_number" type="tel" autoComplete="tel" placeholder="0901234567" value={form.phone_number} onChange={set('phone_number')} error={errors.phone_number} />
          <Field label="BIRTH DATE" icon="cake" name="date_of_birth" type="date" max={new Date().toISOString().slice(0, 10)} value={form.date_of_birth} onChange={set('date_of_birth')} error={errors.date_of_birth} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="gender" className={labelCls}>GENDER</label>
          <div className="relative">
            <Icon name="wc" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-stone-400" />
            <select id="gender" name="gender" value={form.gender} onChange={set('gender')} className={`${inputCls} appearance-none`}>
              <option value="">Select gender</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base text-stone-400" />
          </div>
          {errors.gender && <p className="text-xs text-red-300">{errors.gender}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordField label="PASSWORD" name="password" autoComplete="new-password" placeholder="••••••••" value={form.password} onChange={set('password')} error={errors.password} />
          <PasswordField label="CONFIRM PASSWORD" name="confirm_password" autoComplete="new-password" placeholder="••••••••" value={form.confirm_password} onChange={set('confirm_password')} error={errors.confirm_password} />
        </div>
        <label className="flex items-start gap-2 text-xs leading-4 text-stone-300">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 accent-amber-300" />
          <span>
            I agree to {BRAND}&apos;s <span className="text-amber-300">Terms of Service</span> and{' '}
            <span className="text-amber-300">Privacy Policy</span>.
          </span>
        </label>
        {errors.agree && <p className="-mt-2 text-xs text-red-300">{errors.agree}</p>}
        {serverError && <Alert>{serverError}</Alert>}
        <SubmitButton busy={busy}>CREATE ACCOUNT</SubmitButton>
      </form>
      <p className="flex items-center justify-between border-t border-zinc-800/40 pt-4 text-xs text-stone-300">
        Already have an account?
        <Link to="/login" className="font-semibold uppercase tracking-wide text-amber-300">SIGN IN →</Link>
      </p>
    </AuthLayout>
  )
}
