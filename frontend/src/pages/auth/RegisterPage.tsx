import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EMAIL_RE, PASSWORD_RE, PHONE_RE } from '../../utils/constants'
import { useAuth } from '../../state/authStore'
import { authService } from '../../services/authService'
import { ApiError } from '../../services/apiError'
import type { Gender } from '../../types/auth'
import { AuthAlert, AuthButton, AuthField, AuthHeading, AuthSelect, AuthShell, SecureNote, StepBar } from '../../components/auth/AuthShell'
import { OtpFlow } from '../../components/auth/OtpFlow'
import { ActivatedPanel } from '../../components/auth/ActivatedPanel'
import { authErrorText, CUSTOMER_LOGIN } from '../../components/auth/authData'
import { LEGAL_PATHS, NEW_TAB } from '../../utils/legalPaths'

type Role = 'BUYER' | 'SELLER'
type Step = 'account' | 'profile' | 'otp' | 'done'

interface Form {
  full_name: string
  user_mail: string
  password: string
  confirm_password: string
  user_name: string
  phone_number: string
  gender: Gender | ''
  date_of_birth: string
}
type Errors = Partial<Record<keyof Form | 'agree', string>>

const EMPTY: Form = { full_name: '', user_mail: '', password: '', confirm_password: '', user_name: '', phone_number: '', gender: '', date_of_birth: '' }
const TOTAL_STEPS = 3

/** Ngày yyyy-mm-dd theo giờ máy (toISOString lệch ngày vì dùng UTC). */
function localDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function validateAccount(f: Form, agree: boolean): Errors {
  const e: Errors = {}
  if (f.full_name.trim().length < 2) e.full_name = 'Họ tên tối thiểu 2 ký tự.'
  if (!EMAIL_RE.test(f.user_mail.trim())) e.user_mail = 'Nhập email hợp lệ.'
  if (!PASSWORD_RE.test(f.password)) e.password = 'Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.'
  if (f.confirm_password !== f.password) e.confirm_password = 'Mật khẩu nhập lại không khớp.'
  if (!agree) e.agree = 'Bạn cần đồng ý Điều khoản sử dụng và Chính sách bảo mật.'
  return e
}

function validateProfile(f: Form, today: string): Errors {
  const e: Errors = {}
  if (!/^\S{3,100}$/.test(f.user_name.trim())) e.user_name = 'Tên đăng nhập 3–100 ký tự, không có khoảng trắng.'
  if (!PHONE_RE.test(f.phone_number.replace(/\s/g, ''))) e.phone_number = 'Nhập số điện thoại hợp lệ (vd. 0912345678).'
  if (!f.gender) e.gender = 'Chọn giới tính.'
  if (!f.date_of_birth) e.date_of_birth = 'Chọn ngày sinh.'
  else if (f.date_of_birth >= today) e.date_of_birth = 'Ngày sinh phải ở quá khứ.'
  return e
}

/**
 * Đăng ký: Bước 1 tài khoản (khung D) → Bước 2 hồ sơ (khung G) → gọi API đăng ký → Bước 3 OTP (khung E/F/J)
 * → kích hoạt xong (khung H) thì đăng nhập luôn bằng mật khẩu vừa tạo, <GuestOnly> đưa về trang theo role.
 * Mật khẩu chỉ nằm trong state của trang, không đi qua URL hay history.
 */
export function RegisterPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('account')
  const [role, setRole] = useState<Role>('BUYER')
  const [form, setForm] = useState<Form>(EMPTY)
  const [agree, setAgree] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)

  const now = new Date()
  const today = localDate(now)
  const yesterday = localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const set = (k: keyof Form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }))
  }

  function onAccount(e: FormEvent) {
    e.preventDefault()
    setServerError('')
    const v = validateAccount(form, agree)
    setErrors(v)
    if (Object.keys(v).length === 0) setStep('profile')
  }

  async function onProfile(e: FormEvent) {
    e.preventDefault()
    setServerError('')
    const v = validateProfile(form, today)
    setErrors(v)
    if (Object.keys(v).length > 0) return
    setBusy(true)
    try {
      await authService.register({
        full_name: form.full_name.trim(),
        user_name: form.user_name.trim(),
        user_mail: form.user_mail.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
        phone_number: form.phone_number.replace(/\s/g, ''),
        gender: form.gender as Gender,
        date_of_birth: form.date_of_birth,
        role,
      })
      setStep('otp')
    } catch (err) {
      const msg = authErrorText(err)
      if (err instanceof ApiError && /email/i.test(err.message) && err.status === 409) {
        setErrors({ user_mail: msg })
        setStep('account') // email nằm ở bước 1
      } else if (err instanceof ApiError && /username/i.test(err.message)) setErrors({ user_name: msg })
      else if (err instanceof ApiError && /phone/i.test(err.message)) setErrors({ phone_number: 'Số điện thoại đã được sử dụng.' })
      else setServerError(msg)
    } finally {
      setBusy(false)
    }
  }

  async function finish() {
    try {
      await login({ user_mail: form.user_mail.trim(), password: form.password })
      // <GuestOnly> tự chuyển trang khi đã có user
    } catch {
      navigate('/login', { replace: true, state: { email: form.user_mail.trim(), notice: 'Tài khoản đã kích hoạt. Vui lòng đăng nhập.' } })
    }
  }

  if (step === 'otp') {
    return (
      <OtpFlow
        email={form.user_mail.trim()}
        onEmailChange={(mail) => setForm((f) => ({ ...f, user_mail: mail }))}
        justSent
        onVerified={() => setStep('done')}
        // Tài khoản đã được tạo ở bước 2 nên không quay lại form (gửi lại sẽ báo trùng email)
        onBack={() => navigate('/login', { state: { email: form.user_mail.trim() } })}
        backLabel="← Về đăng nhập"
        step={{ current: 3, total: TOTAL_STEPS }}
      />
    )
  }

  if (step === 'done') {
    return (
      <ActivatedPanel
        name={form.full_name.trim()}
        role={role}
        redirectLabel={role === 'SELLER' ? 'Đang chuyển đến Kênh người bán…' : 'Đang chuyển về trang chủ…'}
        onDone={() => void finish()}
      />
    )
  }

  const stepAside = (n: number) => <span className="luna-num text-xs font-semibold text-luna-primary">Bước {n}/{TOTAL_STEPS}</span>
  const footerNote = <SecureNote>Thông tin của bạn được mã hóa và bảo mật.</SecureNote>

  if (step === 'profile') {
    return (
      <AuthShell
        portal="customer"
      closeTo={CUSTOMER_LOGIN}
        onSubmit={onProfile}
        busy={busy}
        footer={
          <>
            <AuthButton busy={busy} busyLabel="Đang tạo tài khoản…">Lưu và tiếp tục</AuthButton>
            <div className="text-center text-[13px]">
              <button type="button" onClick={() => { setErrors({}); setStep('account') }} className="text-luna-primary hover:underline">
                ← Quay lại bước trước
              </button>
            </div>
            {footerNote}
          </>
        }
      >
        <AuthHeading title="Hoàn thiện hồ sơ" aside={stepAside(2)} />
        <StepBar step={2} total={TOTAL_STEPS} />
        <p className="-mt-1 mb-3 text-xs leading-relaxed text-luna-muted">
          Bạn cần điền đủ thông tin để đặt hàng, đặt cọc đấu giá hoặc đăng bán.
        </p>
        {serverError && <AuthAlert>{serverError}</AuthAlert>}
        <div className="flex flex-col gap-2.5">
          <AuthField compact label="Tên đăng nhập" name="user_name" autoComplete="username" placeholder="minhanh" value={form.user_name} onChange={set('user_name')} error={errors.user_name} autoFocus />
          <AuthField compact label="Số điện thoại" name="phone_number" type="tel" inputMode="tel" autoComplete="tel" placeholder="0912 345 678" value={form.phone_number} onChange={set('phone_number')} error={errors.phone_number} />
          <div className="grid grid-cols-2 gap-2">
            <AuthSelect label="Giới tính" name="gender" value={form.gender} onChange={set('gender')} error={errors.gender}>
              <option value="">Chọn</option>
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </AuthSelect>
            <AuthField compact label="Ngày sinh" name="date_of_birth" type="date" max={yesterday} value={form.date_of_birth} onChange={set('date_of_birth')} error={errors.date_of_birth} />
          </div>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      portal="customer"
      closeTo={CUSTOMER_LOGIN}
      onSubmit={onAccount}
      footer={
        <>
          <AuthButton>Tạo tài khoản</AuthButton>
          <p className="text-center text-[13px] text-luna-muted">
            Đã có tài khoản? <Link to="/login" className="font-medium text-luna-primary hover:underline">Đăng nhập</Link>
          </p>
          {footerNote}
        </>
      }
    >
      <AuthHeading title="Tạo tài khoản" aside={stepAside(1)}>Chọn loại tài khoản để bắt đầu.</AuthHeading>
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/5 p-1" role="radiogroup" aria-label="Loại tài khoản">
        {([
          ['BUYER', 'Người mua — Mua trên sàn & đấu giá'],
          ['SELLER', 'Người bán — Đăng bán & ký gửi'],
        ] as const).map(([r, label]) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={role === r}
            onClick={() => setRole(r)}
            className={`rounded-lg px-2 py-1.5 text-center text-[11px] tracking-wide transition-all ${
              role === r ? 'bg-luna-primary font-semibold text-luna-on-primary' : 'font-medium text-luna-muted hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2.5">
        <AuthField compact label="Họ và tên" name="full_name" autoComplete="name" placeholder="Nguyễn Minh Anh" value={form.full_name} onChange={set('full_name')} error={errors.full_name} />
        <AuthField compact label="Email" name="user_mail" type="email" autoComplete="email" value={form.user_mail} onChange={set('user_mail')} error={errors.user_mail} />
        <div className="grid gap-2 sm:grid-cols-2">
          <AuthField compact label="Mật khẩu" hint="≥ 8 ký tự" name="password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
          <AuthField compact label="Nhập lại mật khẩu" name="confirm_password" type="password" autoComplete="new-password" value={form.confirm_password} onChange={set('confirm_password')} error={errors.confirm_password} />
        </div>
        <label className="flex cursor-pointer items-start gap-2 pt-1 text-xs text-luna-muted">
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => { setAgree(e.target.checked); setErrors((x) => ({ ...x, agree: undefined })) }}
            className="mt-0.5 size-4 shrink-0 accent-luna-primary"
          />
          <span>
            {/* Mở tab mới để không mất thông tin đang điền */}
            Tôi đồng ý với <a href={LEGAL_PATHS.terms} {...NEW_TAB} className="text-luna-primary hover:underline">Điều khoản sử dụng</a> và{' '}
            <a href={LEGAL_PATHS.privacy} {...NEW_TAB} className="text-luna-primary hover:underline">Chính sách bảo mật</a>
          </span>
        </label>
        {errors.agree && <p className="-mt-1 text-xs text-luna-danger">{errors.agree}</p>}
      </div>
    </AuthShell>
  )
}
