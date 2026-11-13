import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EMAIL_RE, PHONE_RE, PASSWORD_RE } from '../utils/constants'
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

type Role = 'BUYER' | 'SELLER'

interface RegisterForm {
  full_name: string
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
  if (f.full_name.trim().length < 2) e.full_name = 'Họ tên tối thiểu 2 ký tự.'
  if (f.user_name.trim().length < 3) e.user_name = 'Tên đăng nhập tối thiểu 3 ký tự.'
  if (!EMAIL_RE.test(f.user_mail.trim())) e.user_mail = 'Nhập email hợp lệ.'
  if (!PHONE_RE.test(f.phone_number.trim())) e.phone_number = 'Nhập số điện thoại hợp lệ (vd. 0901234567).'
  if (!f.gender) e.gender = 'Chọn giới tính.'
  if (!f.date_of_birth) e.date_of_birth = 'Chọn ngày sinh.'
  else if (new Date(f.date_of_birth) > new Date()) e.date_of_birth = 'Ngày sinh không được ở tương lai.'
  if (!PASSWORD_RE.test(f.password)) e.password = 'Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.'
  if (f.confirm_password !== f.password) e.confirm_password = 'Mật khẩu nhập lại không khớp.'
  if (!agree) e.agree = 'Bạn cần đồng ý Điều khoản dịch vụ và Chính sách bảo mật.'
  return e
}

export function RegisterPage() {
  const navigate = useNavigate()
  const [role, setRole] = useState<Role>('BUYER')
  const [form, setForm] = useState<RegisterForm>({
    full_name: '', user_name: '', user_mail: '', phone_number: '', gender: '', date_of_birth: '', password: '', confirm_password: '',
  })
  const [agree, setAgree] = useState(false)
  const [errors, setErrors] = useState<ReturnType<typeof validateRegister>>({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (k: keyof RegisterForm) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  function switchRole(r: Role) {
    setRole(r)
    setErrors({})
    setServerError('')
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setServerError('')
    const v = validateRegister(form, agree)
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
        phone_number: form.phone_number.trim(),
        gender: form.gender as Gender,
        date_of_birth: form.date_of_birth,
        role,
      })
      navigate('/verify-otp', { state: { email: form.user_mail.trim(), justSent: true } })
    } catch (err) {
      setServerError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const isSeller = role === 'SELLER'

  const heroBody = isSeller
    ? 'Đưa sản phẩm lên sàn, tiếp cận người mua và ký gửi đấu giá dễ dàng.'
    : 'Đăng ký để khám phá, đấu giá và sở hữu hàng hiệu, đồ sưu tầm.'

  const formSubtitle = isSeller
    ? 'Đăng ký làm Người bán để đưa sản phẩm vào kho và ký gửi đấu giá.'
    : 'Đăng ký để mua và đấu giá hàng hiệu, đồ sưu tầm.'

  return (
    <AuthLayout
      badge="CREATE ACCOUNT"
      title={<>Bắt đầu cùng Luna Cyana</>}
      body={heroBody}
      footnote="Secure & Confidential Platform"
    >
      <FormHeader
        eyebrow="TẠO TÀI KHOẢN"
        title="Tạo tài khoản"
        subtitle={formSubtitle}
      />

      {/* Role switcher tabs */}
      <div className="flex rounded-xs border border-neutral-700/60 bg-stone-950 p-1 gap-1">
        <button
          id="tab-buyer"
          type="button"
          onClick={() => switchRole('BUYER')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xs py-2.5 text-xs font-semibold uppercase tracking-wide transition-all duration-200 ${
            role === 'BUYER'
              ? 'bg-amber-300 text-yellow-950 shadow-sm'
              : 'text-stone-400 hover:text-stone-200'
          }`}
        >
          <Icon name="shopping_bag" className="text-sm" />
          Người mua
        </button>
        <button
          id="tab-seller"
          type="button"
          onClick={() => switchRole('SELLER')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xs py-2.5 text-xs font-semibold uppercase tracking-wide transition-all duration-200 ${
            role === 'SELLER'
              ? 'bg-amber-300 text-yellow-950 shadow-sm'
              : 'text-stone-400 hover:text-stone-200'
          }`}
        >
          <Icon name="sell" className="text-sm" />
          Người bán
        </button>
      </div>

      {/* Role badge hint */}
      <div className={`flex items-center gap-2 rounded-xs px-3 py-2 text-xs ${
        isSeller ? 'bg-violet-950/50 border border-violet-700/40' : 'bg-amber-300/10 border border-amber-300/20'
      }`}>
        <Icon
          name={isSeller ? 'storefront' : 'person'}
          className={`text-sm ${isSeller ? 'text-violet-400' : 'text-amber-300'}`}
        />
        <span className={isSeller ? 'text-violet-300' : 'text-amber-200'}>
          {isSeller
            ? 'Tài khoản Người bán: thêm sản phẩm vào kho, bán trực tiếp và ký gửi đấu giá.'
            : 'Tài khoản Người mua: xem, đặt giá và mua sản phẩm.'}
        </span>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {/* Full name + Username */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="HỌ TÊN"
            icon="badge"
            name="full_name"
            autoComplete="name"
            placeholder="vd. Nguyễn Văn An"
            value={form.full_name}
            onChange={set('full_name')}
            error={errors.full_name}
          />
          <Field
            label="TÊN ĐĂNG NHẬP"
            icon="alternate_email"
            name="user_name"
            autoComplete="username"
            placeholder="vd. an_nguyen"
            value={form.user_name}
            onChange={set('user_name')}
            error={errors.user_name}
          />
        </div>

        {/* Email */}
        <Field
          label="EMAIL"
          icon="mail"
          name="user_mail"
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          value={form.user_mail}
          onChange={set('user_mail')}
          error={errors.user_mail}
        />

        {/* Phone + Birth date */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="SỐ ĐIỆN THOẠI"
            icon="call"
            name="phone_number"
            type="tel"
            autoComplete="tel"
            placeholder="0901234567"
            value={form.phone_number}
            onChange={set('phone_number')}
            error={errors.phone_number}
          />
          <Field
            label="NGÀY SINH"
            icon="cake"
            name="date_of_birth"
            type="date"
            max={new Date().toISOString().slice(0, 10)}
            value={form.date_of_birth}
            onChange={set('date_of_birth')}
            error={errors.date_of_birth}
          />
        </div>

        {/* Gender */}
        <div className="flex flex-col gap-1">
          <label htmlFor="gender" className={labelCls}>GIỚI TÍNH</label>
          <div className="relative">
            <Icon name="wc" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-stone-400" />
            <select
              id="gender"
              name="gender"
              value={form.gender}
              onChange={set('gender')}
              className={`${inputCls} appearance-none`}
            >
              <option value="">Chọn giới tính</option>
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base text-stone-400" />
          </div>
          {errors.gender && <p className="text-xs text-red-300">{errors.gender}</p>}
        </div>

        {/* Password + Confirm */}
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordField
            label="MẬT KHẨU"
            name="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={form.password}
            onChange={set('password')}
            error={errors.password}
          />
          <PasswordField
            label="NHẬP LẠI MẬT KHẨU"
            name="confirm_password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={form.confirm_password}
            onChange={set('confirm_password')}
            error={errors.confirm_password}
          />
        </div>

        {/* Terms */}
        <label className="flex items-start gap-2 text-xs leading-4 text-stone-300">
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => setAgree(e.target.checked)}
            className="mt-0.5 size-4 accent-amber-300"
          />
          <span>
            Tôi đồng ý với{' '}
            <span className="cursor-pointer text-amber-300 hover:underline">Điều khoản dịch vụ</span>{' '}
            và{' '}
            <span className="cursor-pointer text-amber-300 hover:underline">Chính sách bảo mật</span>.
          </span>
        </label>
        {errors.agree && <p className="-mt-2 text-xs text-red-300">{errors.agree}</p>}

        {serverError && <Alert>{serverError}</Alert>}

        <SubmitButton busy={busy}>
          TẠO TÀI KHOẢN {role === 'SELLER' ? 'NGƯỜI BÁN' : 'NGƯỜI MUA'}
        </SubmitButton>
      </form>

      <p className="flex items-center justify-between border-t border-zinc-800/40 pt-4 text-xs text-stone-300">
        Đã có tài khoản?
        <Link to="/login" className="font-semibold uppercase tracking-wide text-amber-300 hover:text-amber-200 transition-colors">
          ĐĂNG NHẬP →
        </Link>
      </p>
    </AuthLayout>
  )
}
