import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Alert } from '../common/Alert'
import { Field } from '../common/Field'
import { Icon } from '../common/Icon'
import { PasswordField } from '../common/PasswordField'
import { SubmitButton } from '../common/SubmitButton'
import { ApiError, defaultMessage, getErrorMessage } from '../../services/apiError'
import { userService } from '../../services/userService'
import type { Gender } from '../../types/auth'
import type { StaffGroupCode } from '../../types/user'
import { EMAIL_RE, PASSWORD_RE, PHONE_RE, STAFF_GROUP_OPTIONS } from '../../utils/constants'
import { inputCls, labelCls } from '../../utils/styles'

interface StaffForm {
  full_name: string
  user_name: string
  user_mail: string
  phone_number: string
  gender: Gender | ''
  date_of_birth: string
  password: string
  confirm_password: string
  staff_groups: StaffGroupCode[]
}

type StaffFormErrors = Partial<Record<keyof StaffForm, string>>

const EMPTY_FORM: StaffForm = {
  full_name: '', user_name: '', user_mail: '', phone_number: '', gender: '', date_of_birth: '', password: '', confirm_password: '', staff_groups: [],
}

const PASSWORD_RULE = 'Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.'

// Lỗi server gắn được vào một ô cụ thể; các lỗi khác hiện ở Alert cuối form
const SERVER_ERROR_FIELD: Record<string, keyof StaffForm> = {
  'Email đã tồn tại': 'user_mail',
  'Tên đăng nhập đã tồn tại': 'user_name',
  'Số điện thoại đã tồn tại': 'phone_number',
  'Mật khẩu nhập lại không khớp': 'confirm_password',
  'Mật khẩu quá dài (tối đa 72 byte)': 'password',
  'Tên đăng nhập 3–100 ký tự, không có khoảng trắng': 'user_name',
  'Nhập email hợp lệ': 'user_mail',
  'Nhập số điện thoại hợp lệ (vd. 0901234567)': 'phone_number',
  'Họ tên tối đa 150 ký tự': 'full_name',
  'Giới tính phải là Nam, Nữ hoặc Khác': 'gender',
  'Ngày sinh phải ở quá khứ': 'date_of_birth',
  'Invalid staff group': 'staff_groups',
}

/** Ngày yyyy-mm-dd theo giờ máy người dùng (toISOString dùng UTC nên có thể lệch ngày). */
function toLocalDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function validate(f: StaffForm, today: string): StaffFormErrors {
  const e: StaffFormErrors = {}
  const mail = f.user_mail.trim()
  if (f.full_name.trim().length > 150) e.full_name = 'Họ tên tối đa 150 ký tự.'
  if (!/^\S{3,100}$/.test(f.user_name.trim())) e.user_name = 'Tên đăng nhập 3–100 ký tự, không có khoảng trắng.'
  if (!EMAIL_RE.test(mail) || mail.length > 255) e.user_mail = 'Nhập email hợp lệ.'
  if (!PHONE_RE.test(f.phone_number.trim())) e.phone_number = 'Nhập số điện thoại hợp lệ (vd. 0901234567).'
  if (!f.gender) e.gender = 'Chọn giới tính.'
  if (!f.date_of_birth) e.date_of_birth = 'Chọn ngày sinh.'
  else if (f.date_of_birth >= today) e.date_of_birth = 'Ngày sinh phải ở quá khứ.'
  if (!PASSWORD_RE.test(f.password)) e.password = PASSWORD_RULE
  else if (new TextEncoder().encode(f.password).length > 72) e.password = 'Mật khẩu quá dài (tối đa 72 byte).'
  if (f.confirm_password !== f.password) e.confirm_password = 'Mật khẩu nhập lại không khớp.'
  if (f.staff_groups.length === 0) e.staff_groups = 'Chọn ít nhất một nhóm nhân viên.'
  return e
}

export function CreateStaffForm() {
  const [form, setForm] = useState<StaffForm>(EMPTY_FORM)
  const [errors, setErrors] = useState<StaffFormErrors>({})
  const [serverError, setServerError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  // Có lỗi thì đưa con trỏ tới ô sai đầu tiên
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  const set = (k: Exclude<keyof StaffForm, 'staff_groups'>) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  const toggleGroup = (code: StaffGroupCode) =>
    setForm((f) => ({
      ...f,
      staff_groups: f.staff_groups.includes(code) ? f.staff_groups.filter((g) => g !== code) : [...f.staff_groups, code],
    }))

  const today = toLocalDate(new Date())
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setServerError('')
    setSuccess('')
    const v = validate(form, today)
    setErrors(v)
    if (Object.keys(v).length > 0) return
    setBusy(true)
    try {
      const { data } = await userService.createStaff({
        full_name: form.full_name.trim() || undefined,
        user_name: form.user_name.trim(),
        user_mail: form.user_mail.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
        phone_number: form.phone_number.trim(),
        gender: form.gender as Gender,
        date_of_birth: form.date_of_birth,
        staff_groups: form.staff_groups,
      })
      setForm(EMPTY_FORM)
      const groups = data.staff_groups?.length ? ` Nhóm: ${data.staff_groups.join(', ')}.` : ''
      setSuccess(`Đã tạo tài khoản nhân viên ${data.userName} (${data.userMail}). Tài khoản đăng nhập được ngay.${groups}`)
    } catch (err) {
      const message = getErrorMessage(err)
      const status = err instanceof ApiError ? err.status : undefined
      const field = status === 422 ? 'password' : SERVER_ERROR_FIELD[message]
      if (field) setErrors({ [field]: message })
      // 401: báo hết phiên; 5xx: nội dung từ server có thể là chi tiết nội bộ nên không hiển thị
      else if (status === 401) setServerError(defaultMessage(401))
      else if (status !== undefined && status >= 500) setServerError(defaultMessage(500))
      else setServerError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="create-staff-title" className="nx-plate flex max-w-3xl flex-col gap-5 p-5 sm:p-8">
      <div className="flex flex-col gap-1">
        <h2 id="create-staff-title" className="font-display text-2xl font-normal text-luna-text">Tạo tài khoản nhân viên</h2>
        <p className="text-sm leading-5 text-luna-body">Tài khoản mới luôn có vai trò Nhân viên. Chọn nhóm nhân viên để quyết định tài khoản được làm gì.</p>
      </div>

      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="HỌ TÊN (TUỲ CHỌN)" icon="badge" name="full_name" autoComplete="off" maxLength={150} value={form.full_name} onChange={set('full_name')} error={errors.full_name} />
          <Field label="TÊN ĐĂNG NHẬP" icon="alternate_email" name="user_name" autoComplete="off" maxLength={100} value={form.user_name} onChange={set('user_name')} error={errors.user_name} />
        </div>

        <Field label="EMAIL" icon="mail" name="user_mail" type="email" autoComplete="off" maxLength={255} placeholder="name@example.com" value={form.user_mail} onChange={set('user_mail')} error={errors.user_mail} />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="SỐ ĐIỆN THOẠI" icon="call" name="phone_number" type="tel" autoComplete="off" placeholder="0901234567" value={form.phone_number} onChange={set('phone_number')} error={errors.phone_number} />
          <Field label="NGÀY SINH" icon="cake" name="date_of_birth" type="date" max={toLocalDate(yesterday)} value={form.date_of_birth} onChange={set('date_of_birth')} error={errors.date_of_birth} />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="gender" className={labelCls}>GIỚI TÍNH</label>
          <div className="relative">
            <Icon name="wc" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-luna-muted" />
            <select id="gender" name="gender" aria-invalid={!!errors.gender} value={form.gender} onChange={set('gender')} className={`${inputCls} appearance-none`}>
              <option value="">Chọn giới tính</option>
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base text-luna-muted" />
          </div>
          {errors.gender && <p className="text-xs text-luna-danger">{errors.gender}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordField label="MẬT KHẨU" name="password" autoComplete="new-password" placeholder="••••••••" value={form.password} onChange={set('password')} error={errors.password} />
          <PasswordField label="NHẬP LẠI MẬT KHẨU" name="confirm_password" autoComplete="new-password" placeholder="••••••••" value={form.confirm_password} onChange={set('confirm_password')} error={errors.confirm_password} />
        </div>

        <fieldset className="flex flex-col gap-2" aria-describedby={errors.staff_groups ? 'staff-groups-error' : undefined}>
          <legend className={`${labelCls} mb-1`}>NHÓM NHÂN VIÊN</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {STAFF_GROUP_OPTIONS.map((g) => {
              const checked = form.staff_groups.includes(g.code)
              return (
                <label
                  key={g.code}
                  className={`flex cursor-pointer items-start gap-3 rounded-xs border px-3.5 py-3 transition-colors ${
                    checked ? 'border-luna-primary/70 bg-luna-primary/5' : 'border-luna-line bg-luna-surface/80 hover:border-luna-muted'
                  }`}
                >
                  <input
                    type="checkbox"
                    name="staff_groups"
                    value={g.code}
                    checked={checked}
                    onChange={() => toggleGroup(g.code)}
                    aria-invalid={!!errors.staff_groups}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-luna-primary-hover"
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold text-luna-text">{g.name}</span>
                    <span className="text-xs leading-4 text-luna-muted">{g.description}</span>
                  </span>
                </label>
              )
            })}
          </div>
          {errors.staff_groups && <p id="staff-groups-error" className="text-xs text-luna-danger">{errors.staff_groups}</p>}
        </fieldset>

        {serverError && <Alert>{serverError}</Alert>}
        {success && <Alert kind="success">{success}</Alert>}

        <SubmitButton busy={busy}>TẠO TÀI KHOẢN NHÂN VIÊN</SubmitButton>
      </form>
    </section>
  )
}
