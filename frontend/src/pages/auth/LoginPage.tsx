import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { EMAIL_RE } from '../../utils/constants'
import { useAuth } from '../../state/authStore'
import { rememberedEmail, setRememberedEmail } from '../../utils/authMemory'
import { AuthAlert, AuthButton, AuthField, AuthHeading, AuthShell, SecureNote } from '../../components/auth/AuthShell'
import { classifyLoginError, INTERNAL_LOGIN } from '../../components/auth/authData'
import type { LoginFailKind } from '../../components/auth/authData'

const FAIL_TITLE: Record<LoginFailKind, string> = {
  credentials: 'Xác thực không thành công',
  locked: 'Tài khoản tạm thời bị khoá',
  unverified: 'Tài khoản chưa được kích hoạt',
  throttled: 'Tạm khoá đăng nhập',
  other: 'Không đăng nhập được',
}

/**
 * Đăng nhập khách hàng (Buyer/Seller) — gộp khung A mặc định, B sai thông tin (trăng máu), C đang xác thực.
 * Đăng nhập xong <GuestOnly> (router) tự chuyển về trang trước đó hoặc trang chủ theo role.
 */
export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const state = useLocation().state as { notice?: string; email?: string } | null

  const [email, setEmail] = useState(() => state?.email ?? rememberedEmail())
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(() => !!rememberedEmail())
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string }>({})
  const [fail, setFail] = useState<{ kind: LoginFailKind; message: string } | null>(null)
  const [busy, setBusy] = useState(false)

  // Mọi lỗi đăng nhập (sai thông tin, khoá, chưa xác thực, lỗi mạng, nhập thiếu) đều chuyển sang trăng đỏ
  const blood = !!fail || !!fieldError.email || !!fieldError.password

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFail(null)
    const mail = email.trim()
    const errs = {
      email: EMAIL_RE.test(mail) ? undefined : 'Nhập email hợp lệ.',
      password: password ? undefined : 'Nhập mật khẩu.',
    }
    setFieldError(errs)
    if (errs.email || errs.password) return
    setBusy(true)
    try {
      await login({ user_mail: mail, password })
      setRememberedEmail(remember ? mail : null)
    } catch (err) {
      setFail(classifyLoginError(err))
    } finally {
      setBusy(false)
    }
  }

  const clearFail = () => fail?.kind === 'credentials' && setFail(null)

  return (
    <AuthShell
      portal="customer"
      tone={blood ? 'blood' : 'silver'}
      onSubmit={onSubmit}
      busy={busy}
      footer={
        <>
          <AuthButton busy={busy} busyLabel="Đang đăng nhập…">Đăng nhập</AuthButton>
          {busy ? (
            <p className="text-center text-xs text-luna-primary motion-safe:animate-pulse">Đang thiết lập kết nối an toàn...</p>
          ) : (
            <p className="text-center text-[13px] text-luna-muted">
              Chưa có tài khoản? <Link to="/register" className="font-medium text-luna-primary hover:underline">Đăng ký</Link>
            </p>
          )}
          <SecureNote tone={blood ? 'blood' : 'silver'}>Thông tin của bạn được mã hóa và bảo mật.</SecureNote>
          <div className="mt-1 flex items-center justify-between gap-3 border-t border-luna-primary/20 pt-3 text-xs text-luna-muted">
            <span>Bạn là nhân viên Luna Cyana?</span>
            <Link to={INTERNAL_LOGIN} className="inline-flex items-center gap-1 font-medium text-luna-primary hover:underline">
              <span className="material-symbols-outlined text-sm">key</span>
              Đăng nhập cổng nội bộ →
            </Link>
          </div>
        </>
      }
    >
      <AuthHeading title="Chào mừng trở lại">
        {busy ? 'Đang xác thực thông tin tài khoản...' : 'Đăng nhập để tiếp tục mua sắm và đấu giá.'}
      </AuthHeading>

      {state?.notice && !fail && <AuthAlert tone="success">{state.notice}</AuthAlert>}
      {fail && (
        <AuthAlert
          tone={fail.kind === 'unverified' ? 'info' : 'error'}
          title={FAIL_TITLE[fail.kind]}
          icon={fail.kind === 'locked' ? 'lock_person' : fail.kind === 'unverified' ? 'mark_email_unread' : undefined}
        >
          {fail.message}
          {fail.kind === 'unverified' && (
            <button
              type="button"
              onClick={() => navigate('/verify-otp', { state: { email: email.trim() } })}
              className="mt-1.5 block font-semibold text-luna-primary hover:underline"
            >
              Nhập mã xác thực →
            </button>
          )}
        </AuthAlert>
      )}

      <div className={`flex flex-col gap-4 transition-opacity ${busy ? 'pointer-events-none opacity-50' : ''}`}>
        <AuthField
          label="Email"
          icon="mail"
          name="user_mail"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); clearFail() }}
          error={fieldError.email ?? fail?.kind === 'credentials'}
          disabled={busy}
          autoFocus={!email}
        />
        <AuthField
          label="Mật khẩu"
          icon="lock"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => { setPassword(e.target.value); clearFail() }}
          error={fieldError.password ?? fail?.kind === 'credentials'}
          disabled={busy}
          autoFocus={!!email}
        />
        <div className="flex items-center justify-between gap-3 pt-0.5 text-[13px]">
          <label className="flex cursor-pointer items-center gap-2 text-luna-muted">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-luna-primary" />
            Ghi nhớ email đăng nhập
          </label>
          <Link to="/forgot-password" state={{ email: email.trim() }} className="text-luna-primary hover:underline">Quên mật khẩu?</Link>
        </div>
      </div>
    </AuthShell>
  )
}
