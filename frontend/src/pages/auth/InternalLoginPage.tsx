import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { EMAIL_RE } from '../../utils/constants'
import { useAuth } from '../../state/authStore'
import { getPrimaryRole, getRoleHome, isConsoleRole, resolveLoginRedirect } from '../../utils/roles'
import { consoleSessionEmail } from '../../utils/authMemory'
import type { User } from '../../types/auth'
import { Splash } from '../../components/common/Splash'
import { AuthAlert, AuthButton, AuthField, AuthHeading, AuthShell, RedirectProgress, SecureNote, SuccessMark } from '../../components/auth/AuthShell'
import { classifyLoginError, CUSTOMER_LOGIN, INTERNAL_FORGOT } from '../../components/auth/authData'
import type { LoginFailKind } from '../../components/auth/authData'
import { useRedirectProgress } from '../../components/auth/useRedirectProgress'

type Fail = { kind: LoginFailKind; message: string; email: string }

/** Cổng nội bộ quay về trang đăng nhập khách hàng (không về trang chủ) */
const backHome = (
  <Link to={CUSTOMER_LOGIN} className="shrink-0 text-luna-muted transition-colors hover:text-white">← Về trang đăng nhập</Link>
)

/** Khung F: chào + vai trò, tự chuyển vào khu vực làm việc. */
function SuccessPanel({ user, to }: { user: User; to: string }) {
  const navigate = useNavigate()
  const pct = useRedirectProgress(() => navigate(to, { replace: true }), 2000)
  const admin = getPrimaryRole(user.roles) === 'ADMIN'
  return (
    <AuthShell
      portal="internal"
      badge={{ label: 'Xác thực thành công' }}
      footer={
        <>
          <RedirectProgress label="Đang chuyển đến khu vực làm việc của bạn…" pct={pct} />
          <div className="flex items-center justify-between text-xs text-luna-muted">
            <span>Tự động chuyển tiếp…</span>
            <button type="button" onClick={() => navigate(to, { replace: true })} className="font-medium text-luna-primary hover:underline">
              Chuyển tiếp ngay →
            </button>
          </div>
        </>
      }
    >
      <div className="mt-3 flex flex-col items-center text-center" role="status">
        <SuccessMark />
        <h2 className="text-[22px] font-semibold text-white">Xin chào, {user.full_name || user.user_name}</h2>
        <p className="mt-1 text-[13px] text-luna-muted">{user.user_mail}</p>
        <span className="mt-4 rounded-full bg-luna-primary px-4 py-1.5 text-xs font-semibold tracking-wider text-luna-on-primary">
          {admin ? 'QUẢN TRỊ VIÊN' : 'NHÂN VIÊN'}
        </span>
      </div>
    </AuthShell>
  )
}

/**
 * Đăng nhập cổng nội bộ (Staff/Admin), cùng API /auth/login với khách hàng:
 * A mặc định · B sai thông tin · C đang xác thực · D bị khoá · E tài khoản khách hàng (sai phân vùng)
 * · F thành công → chuyển vào console · G phiên hết hạn (RoleGuard gửi state.expired).
 * Không nằm trong <GuestOnly> vì cần tự hiện màn F/E sau khi đăng nhập.
 */
export function InternalLoginPage() {
  const { user, loading, login, logout } = useAuth()
  const navigate = useNavigate()
  const state = useLocation().state as { from?: unknown; expired?: boolean; email?: string; notice?: string } | null

  const [expired, setExpired] = useState(!!state?.expired)
  const [email, setEmail] = useState(() => state?.email ?? (state?.expired ? consoleSessionEmail() : ''))
  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string }>({})
  const [fail, setFail] = useState<Fail | null>(null)
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState<'form' | 'success' | 'denied'>('form')

  if (loading) return <Splash />

  // Mở trang khi đã đăng nhập sẵn: Staff/Admin vào thẳng console, khách hàng thấy màn sai phân vùng
  if (user && phase === 'form' && !busy) {
    if (isConsoleRole(getPrimaryRole(user.roles))) return <Navigate to={resolveLoginRedirect(user.roles, state?.from)} replace />
  }
  if (user && phase === 'success') return <SuccessPanel user={user} to={resolveLoginRedirect(user.roles, state?.from)} />

  if (user && (phase === 'denied' || (phase === 'form' && !busy))) {
    return (
      <AuthShell
        portal="internal"
        tone="blood"
        badge={{ label: 'Sai phân vùng', tone: 'red' }}
        footer={
          <>
            <AuthButton type="button" icon="login" onClick={() => navigate(getRoleHome(user.roles))}>Đi tới Luna Cyana</AuthButton>
            <SecureNote tone="blood" icon="domain" aside={
              <button
                type="button"
                onClick={() => void logout().then(() => { setPhase('form'); setPassword('') })}
                className="shrink-0 text-luna-muted transition-colors hover:text-white"
              >
                ← Đổi tài khoản
              </button>
            }>
              Luna Cyana dành cho khách hàng
            </SecureNote>
          </>
        }
      >
        <AuthAlert large icon="do_not_disturb_on" title="Không có quyền truy cập cổng nội bộ">
          Tài khoản này là tài khoản khách hàng và không có quyền truy cập cổng nội bộ. Nếu bạn là nhân sự Luna Cyana,
          hãy đăng nhập bằng tài khoản nhân viên do quản trị viên cấp.
        </AuthAlert>
        <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-center text-[13px] text-luna-muted">
          Đang đăng nhập bằng tài khoản: <span className="font-medium text-white">{user.user_mail}</span>
        </p>
      </AuthShell>
    )
  }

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
      const signedIn = await login({ user_mail: mail, password })
      setPhase(isConsoleRole(getPrimaryRole(signedIn.roles)) ? 'success' : 'denied')
      setExpired(false)
    } catch (err) {
      setFail({ ...classifyLoginError(err), email: mail })
    } finally {
      setBusy(false)
    }
  }

  // Khung D: tài khoản bị khoá
  if (fail?.kind === 'locked') {
    return (
      <AuthShell
        portal="internal"
        tone="blood"
        badge={{ label: 'Đã khóa', tone: 'red' }}
        footer={
          <>
            <AuthButton type="button" variant="outline" icon="person_search" onClick={() => { setFail(null); setPassword('') }}>
              Đăng nhập tài khoản khác
            </AuthButton>
            <p className="text-center text-xs text-luna-muted">Liên hệ quản trị viên Luna Cyana để được mở khóa tài khoản.</p>
            <SecureNote tone="blood" icon="lock" aside={backHome}>Tài khoản đang tạm ngưng</SecureNote>
          </>
        }
      >
        <AuthAlert large icon="lock_person" title="Tài khoản tạm thời bị khóa">
          Tài khoản của bạn đã bị khóa hoặc đã bị thu hồi quyền truy cập. Vui lòng liên hệ quản trị viên.
        </AuthAlert>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-luna-input/20 p-3 text-sm text-white">
          <span className="truncate">{fail.email}</span>
          <span className="shrink-0 rounded-full border border-luna-danger/40 px-2 py-0.5 text-[11px] font-semibold text-luna-danger">Tạm ngưng</span>
        </div>
      </AuthShell>
    )
  }

  // Mọi lỗi đăng nhập (sai thông tin, chưa xác thực, lỗi mạng, nhập thiếu) đều chuyển sang trăng đỏ
  const blood = !!fail || !!fieldError.email || !!fieldError.password
  const clearFail = () => fail?.kind === 'credentials' && setFail(null)

  return (
    <AuthShell
      portal="internal"
      tone={blood ? 'blood' : 'silver'}
      badge={expired ? { label: 'Phiên hết hạn' } : { label: 'Cổng nội bộ', tone: blood ? 'red' : 'cyan' }}
      onSubmit={onSubmit}
      busy={busy}
      footer={
        <>
          <AuthButton busy={busy} busyLabel="Đang xác thực…">{expired ? 'Tiếp tục phiên làm việc' : 'Đăng nhập'}</AuthButton>
          {busy && <p className="text-center text-xs text-luna-primary motion-safe:animate-pulse">Đang kiểm tra quyền truy cập...</p>}
          {expired ? (
            <SecureNote icon="history" aside={
              <button type="button" onClick={() => { setExpired(false); setEmail(''); setPassword('') }} className="shrink-0 text-luna-muted hover:text-white">
                Đăng nhập tài khoản khác
              </button>
            }>
              Đăng nhập lại để quay về trang đang làm
            </SecureNote>
          ) : (
            <SecureNote tone={blood ? 'blood' : 'silver'} icon={blood ? 'security' : 'shield'} aside={backHome}>
              {blood ? 'Phiên bảo mật ghi nhận IP & thiết bị.' : 'Khu vực dành riêng cho nhân viên.'}
            </SecureNote>
          )}
        </>
      }
    >
      <AuthHeading title="Đăng nhập nội bộ">
        {busy ? 'Đang xác thực thông tin tài khoản...' : 'Sử dụng tài khoản được cấp bởi quản trị viên.'}
      </AuthHeading>

      {expired && !fail && (
        <AuthAlert tone="info" title="Phiên đăng nhập đã hết hạn">Vui lòng nhập lại mật khẩu để tiếp tục.</AuthAlert>
      )}
      {state?.notice && !fail && !expired && <AuthAlert tone="success">{state.notice}</AuthAlert>}
      {fail && (
        <AuthAlert tone={fail.kind === 'unverified' ? 'info' : 'error'} title={fail.kind === 'throttled' ? 'Tạm khóa đăng nhập' : 'Xác thực không thành công'}>
          {fail.message}
        </AuthAlert>
      )}

      <div className={`flex flex-col gap-4 transition-opacity ${busy ? 'pointer-events-none opacity-50' : ''}`}>
        <AuthField
          label="Email công việc"
          icon="mail"
          name="user_mail"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => { setEmail(e.target.value); clearFail() }}
          error={fieldError.email ?? fail?.kind === 'credentials'}
          disabled={busy}
          autoFocus={!email}
        />
        <AuthField
          label={expired ? 'Nhập lại mật khẩu' : 'Mật khẩu'}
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
        <div className="flex justify-end pt-0.5">
          <Link to={INTERNAL_FORGOT} state={{ email: email.trim() }} className="text-[13px] text-luna-primary hover:underline">Quên mật khẩu?</Link>
        </div>
      </div>
    </AuthShell>
  )
}
