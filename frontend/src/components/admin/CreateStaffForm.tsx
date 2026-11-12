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

const PASSWORD_RULE = 'Min 8 chars with upper, lower, number and special character.'

// Lỗi server gắn được vào một ô cụ thể; các lỗi khác hiện ở Alert cuối form
const SERVER_ERROR_FIELD: Record<string, keyof StaffForm> = {
  'Email already exists': 'user_mail',
  'Username already exists': 'user_name',
  'Phone number already exists': 'phone_number',
  'Passwords do not match': 'confirm_password',
  'Password is too long (max 72 bytes)': 'password',
  'Username must be 3-100 characters with no spaces': 'user_name',
  'Enter a valid email address': 'user_mail',
  'Enter a valid phone number (e.g. 0901234567)': 'phone_number',
  'Full name must not exceed 150 characters': 'full_name',
  'Gender must be MALE, FEMALE or OTHER': 'gender',
  'Birth date must be in the past': 'date_of_birth',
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
  if (f.full_name.trim().length > 150) e.full_name = 'Full name must not exceed 150 characters.'
  if (!/^\S{3,100}$/.test(f.user_name.trim())) e.user_name = 'Username must be 3-100 characters with no spaces.'
  if (!EMAIL_RE.test(mail) || mail.length > 255) e.user_mail = 'Enter a valid email address.'
  if (!PHONE_RE.test(f.phone_number.trim())) e.phone_number = 'Enter a valid phone number (e.g. 0901234567).'
  if (!f.gender) e.gender = 'Select a gender.'
  if (!f.date_of_birth) e.date_of_birth = 'Select a birth date.'
  else if (f.date_of_birth >= today) e.date_of_birth = 'Birth date must be in the past.'
  if (!PASSWORD_RE.test(f.password)) e.password = PASSWORD_RULE
  else if (new TextEncoder().encode(f.password).length > 72) e.password = 'Password is too long (max 72 bytes).'
  if (f.confirm_password !== f.password) e.confirm_password = 'Passwords do not match.'
  if (f.staff_groups.length === 0) e.staff_groups = 'Select at least one staff group.'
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
      const groups = data.staff_groups?.length ? ` Groups: ${data.staff_groups.join(', ')}.` : ''
      setSuccess(`Staff account ${data.userName} (${data.userMail}) was created. It can sign in right away.${groups}`)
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
        <h2 id="create-staff-title" className="font-display text-2xl font-normal text-stone-200">Create Staff Account</h2>
        <p className="text-sm leading-5 text-stone-300">The new account always gets the Staff role. Pick the staff groups that decide what it can do.</p>
      </div>

      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="FULL NAME (OPTIONAL)" icon="badge" name="full_name" autoComplete="off" maxLength={150} value={form.full_name} onChange={set('full_name')} error={errors.full_name} />
          <Field label="USERNAME" icon="alternate_email" name="user_name" autoComplete="off" maxLength={100} value={form.user_name} onChange={set('user_name')} error={errors.user_name} />
        </div>

        <Field label="EMAIL ADDRESS" icon="mail" name="user_mail" type="email" autoComplete="off" maxLength={255} placeholder="name@example.com" value={form.user_mail} onChange={set('user_mail')} error={errors.user_mail} />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="PHONE NUMBER" icon="call" name="phone_number" type="tel" autoComplete="off" placeholder="0901234567" value={form.phone_number} onChange={set('phone_number')} error={errors.phone_number} />
          <Field label="BIRTH DATE" icon="cake" name="date_of_birth" type="date" max={toLocalDate(yesterday)} value={form.date_of_birth} onChange={set('date_of_birth')} error={errors.date_of_birth} />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="gender" className={labelCls}>GENDER</label>
          <div className="relative">
            <Icon name="wc" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-stone-400" />
            <select id="gender" name="gender" aria-invalid={!!errors.gender} value={form.gender} onChange={set('gender')} className={`${inputCls} appearance-none`}>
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

        <fieldset className="flex flex-col gap-2" aria-describedby={errors.staff_groups ? 'staff-groups-error' : undefined}>
          <legend className={`${labelCls} mb-1`}>STAFF GROUPS</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {STAFF_GROUP_OPTIONS.map((g) => {
              const checked = form.staff_groups.includes(g.code)
              return (
                <label
                  key={g.code}
                  className={`flex cursor-pointer items-start gap-3 rounded-xs border px-3.5 py-3 transition-colors ${
                    checked ? 'border-amber-300/70 bg-amber-300/5' : 'border-neutral-700 bg-stone-950/80 hover:border-neutral-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    name="staff_groups"
                    value={g.code}
                    checked={checked}
                    onChange={() => toggleGroup(g.code)}
                    aria-invalid={!!errors.staff_groups}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-amber-400"
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold text-stone-100">{g.name}</span>
                    <span className="text-xs leading-4 text-stone-400">{g.description}</span>
                  </span>
                </label>
              )
            })}
          </div>
          {errors.staff_groups && <p id="staff-groups-error" className="text-xs text-red-300">{errors.staff_groups}</p>}
        </fieldset>

        {serverError && <Alert>{serverError}</Alert>}
        {success && <Alert kind="success">{success}</Alert>}

        <SubmitButton busy={busy}>CREATE STAFF ACCOUNT</SubmitButton>
      </form>
    </section>
  )
}
