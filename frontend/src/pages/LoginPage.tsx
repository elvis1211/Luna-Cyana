import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BRAND, EMAIL_RE } from '../utils/constants'
import { btnSecondary } from '../utils/styles'
import { useAuth } from '../state/authStore'
import { Icon } from '../components/common/Icon'
import { Alert } from '../components/common/Alert'
import { Field } from '../components/common/Field'
import { PasswordField } from '../components/common/PasswordField'
import { SubmitButton } from '../components/common/SubmitButton'
import { FormHeader } from '../components/common/FormHeader'
import { AuthLayout } from '../components/layout/AuthLayout'
import { ApiError, getErrorMessage } from '../services/apiError'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as { notice?: string; email?: string } | null

  const [email, setEmail] = useState(state?.email ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [needVerify, setNeedVerify] = useState(false)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNeedVerify(false)
    if (!EMAIL_RE.test(email.trim()) || !password) {
      setError('Vui lòng nhập email và mật khẩu hợp lệ.')
      return
    }
    setBusy(true)
    try {
      await login({ user_mail: email.trim(), password })
      // Đăng nhập xong -> <GuestOnly> trong router.tsx tự chuyển trang
    } catch (err) {
      setError(getErrorMessage(err))
      if (err instanceof ApiError && err.status === 403) setNeedVerify(true) // chưa verify / bị khoá
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      badge="LOT 42 • MASTERWORKS OF CHRONOMETRY"
      title={<>Nơi những món đồ giá trị tìm đúng người sưu tầm.</>}
      body="Access authenticated provenance archives, real-time audio feeds direct from the rostrum, and discrete private treaty transactions."
      footnote="TLS 1.3 256-Bit Secure"
    >
      <FormHeader eyebrow="ĐĂNG NHẬP" title="Đăng nhập" subtitle="Nhập email và mật khẩu để vào tài khoản." />
      {state?.notice && <Alert kind="success">{state.notice}</Alert>}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label="EMAIL" icon="mail" name="user_mail" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField label="MẬT KHẨU" name="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <Alert>{error}</Alert>}
        {needVerify && (
          <button
            type="button"
            onClick={() => navigate('/verify-otp', { state: { email: email.trim() } })}
            className="text-left text-xs font-semibold text-amber-300 underline"
          >
            Account not verified? Enter your OTP →
          </button>
        )}
        <SubmitButton busy={busy}>ĐĂNG NHẬP</SubmitButton>
      </form>
      <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-stone-300">
        <span className="h-px flex-1 bg-neutral-700" />MỚI ĐẾN {BRAND}?<span className="h-px flex-1 bg-neutral-700" />
      </div>
      <Link to="/register" className={btnSecondary}>
        <Icon name="person_add" className="text-sm text-amber-300" />
        TẠO TÀI KHOẢN
      </Link>
      <p className="border-t border-zinc-800/40 pt-4 text-center text-xs text-stone-300">
        Quên mật khẩu?{' '}
        <Link to="/forgot-password" className="font-semibold text-amber-300 underline">Đặt lại mật khẩu</Link>
      </p>
    </AuthLayout>
  )
}
