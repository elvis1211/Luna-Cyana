import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { initials, useBuyerShell } from '../../components/buyer/buyerShell'
import { Banner, PageHeader, Panel, SectionTitle } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, labelCls } from '../../components/buyer/buyerStyles'
import { BuyerAddressBook } from '../../components/buyer/BuyerAddressBook'
import { Icon } from '../../components/common/Icon'
import { getErrorMessage } from '../../services/apiError'
import { getMyProfile, updateMyProfile } from '../../services/api/profileApi'
import { addressService } from '../../services/addressService'
import type { SavedAddress } from '../../types/address'
import type { UpdateProfilePayload, UserProfile } from '../../types/profile'
import { formatReputation, reputationScore } from '../../utils/reputation'

type Gender = '' | 'MALE' | 'FEMALE' | 'OTHER'
type Draft = { fullName: string; phone: string; gender: Gender; birthDate: string }

const GENDERS: { value: Gender; label: string }[] = [
  { value: '', label: 'Không chọn' },
  { value: 'MALE', label: 'Nam' },
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'OTHER', label: 'Khác' },
]

const ROLE_LABEL: Record<string, string> = { BUYER: 'Người mua', SELLER: 'Người bán' }

const toDraft = (p: UserProfile): Draft => ({ fullName: p.full_name ?? '', phone: p.phone_number ?? '', gender: p.gender ?? '', birthDate: p.date_of_birth ?? '' })
const toPayload = (d: Draft): UpdateProfilePayload => ({
  full_name: d.fullName.trim(),
  phone_number: d.phone.trim(),
  gender: d.gender || null,
  date_of_birth: d.birthDate || null,
})
const sameDraft = (a: Draft, b: Draft) => a.fullName.trim() === b.fullName.trim() && a.phone.trim() === b.phone.trim() && a.gender === b.gender && a.birthDate === b.birthDate

/**
 * Hồ sơ của tôi (Hồ_sơ_buyer.html): GET/PUT /profile/me, sổ địa chỉ /user/addresses.
 * Thiết kế có eKYC, hạng VIP, lịch sử điểm uy tín, concierge… backend chưa có nên không hiển thị.
 */
export function BuyerProfilePage() {
  return (
    <BuyerLayout title="Hồ sơ của tôi">
      <Profile />
    </BuyerLayout>
  )
}

function Profile() {
  const { refresh: refreshShell } = useBuyerShell()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState<Draft>({ fullName: '', phone: '', gender: '', birthDate: '' })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState('')
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [addrLoading, setAddrLoading] = useState(true)
  const [addrError, setAddrError] = useState('')

  useEffect(() => {
    let active = true
    getMyProfile()
      .then((p) => { if (active) { setProfile(p); setDraft(toDraft(p)) } })
      .catch((e) => active && setLoadError(getErrorMessage(e)))
    addressService.listAddresses()
      .then((rows) => active && setAddresses(rows))
      .catch((e) => active && setAddrError(getErrorMessage(e)))
      .finally(() => active && setAddrLoading(false))
    return () => { active = false }
  }, [])

  const reloadAddresses = useCallback(async () => {
    setAddresses(await addressService.listAddresses())
    setAddrError('')
  }, [])

  const original = profile ? toDraft(profile) : draft
  const dirty = profile != null && !sameDraft(draft, original)

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!dirty) return
    setSaving(true)
    setSaveError('')
    setNotice('')
    try {
      const updated = await updateMyProfile(toPayload(draft))
      setProfile(updated)
      setDraft(toDraft(updated))
      setNotice('Đã lưu thông tin hồ sơ.')
      refreshShell()
    } catch (err) {
      setSaveError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  // Độ hoàn thiện hồ sơ tính từ dữ liệu thật đang có
  const checks = profile
    ? [
        { ok: !!profile.full_name, label: 'họ tên' },
        { ok: !!profile.phone_number, label: 'số điện thoại' },
        { ok: !!profile.gender, label: 'giới tính' },
        { ok: !!profile.date_of_birth, label: 'ngày sinh' },
        { ok: addresses.length > 0, label: 'địa chỉ nhận hàng' },
      ]
    : []
  const done = checks.filter((c) => c.ok).length
  const percent = checks.length ? Math.round((done / checks.length) * 100) : 0
  const missing = checks.filter((c) => !c.ok).map((c) => c.label)

  const name = profile?.full_name || profile?.user_name || '—'
  const rating = profile?.rating != null ? Number(profile.rating) : null
  const reputation = reputationScore(profile, 'BUYER')

  return (
    <div className="flex flex-col gap-8">
      <PageHeader trail={['Tài khoản', 'Thông tin cá nhân']} title="Hồ sơ của tôi" text="Quản lý thông tin cá nhân, liên hệ và địa chỉ nhận hàng." />

      {loadError && <Banner tone="alert" icon="cloud_off" title="Không tải được hồ sơ">{loadError}</Banner>}

      {/* Thẻ tóm tắt */}
      <section className="relative overflow-hidden rounded-luna border border-luna-line bg-gradient-to-br from-luna-elevated/80 via-luna-card to-luna-surface p-6 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-luna-primary/10 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-5">
            <div className="relative shrink-0">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="size-20 rounded-full object-cover ring-2 ring-luna-primary/60 ring-offset-4 ring-offset-luna-card" />
              ) : (
                <span className="grid size-20 place-items-center rounded-full bg-luna-elevated text-2xl font-semibold text-luna-primary ring-2 ring-luna-primary/60 ring-offset-4 ring-offset-luna-card" aria-hidden="true">
                  {name === '—' ? '—' : initials(name)}
                </span>
              )}
              {profile?.email_verified && (
                <span className="absolute -bottom-1 -right-1 grid size-7 place-items-center rounded-full border-2 border-luna-card bg-luna-primary text-luna-on-primary" title="Email đã xác thực">
                  <Icon name="verified" className="text-base" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-2xl font-semibold text-luna-text">{name}</h2>
                {(profile?.roles ?? []).filter((r) => ROLE_LABEL[r]).map((r) => (
                  <span key={r} className="rounded-full bg-luna-elevated px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-luna-primary">{ROLE_LABEL[r]}</span>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-luna-body">
                <span className="flex min-w-0 items-center gap-1"><Icon name="alternate_email" className="text-base text-luna-primary" /><span className="truncate">{profile?.user_mail ?? '—'}</span></span>
                {profile?.email_verified && <span className="flex items-center gap-1.5 text-luna-success"><span className="size-1.5 rounded-full bg-luna-success" />Email đã xác thực</span>}
                {profile && <span className="luna-num flex items-center gap-1"><Icon name="badge" className="text-base" />ID #{profile.user_id}</span>}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-4 rounded-luna-sm border border-luna-line bg-luna-surface/60 px-5 py-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Điểm uy tín</p>
              <p className="luna-num mt-1 text-3xl font-bold text-luna-primary">{reputation != null ? formatReputation(reputation) : '—'}</p>
              <p className="luna-num text-xs text-luna-body">trên thang 100</p>
            </div>
            <span className="grid size-12 place-items-center rounded-full bg-luna-elevated text-luna-primary"><Icon name="workspace_premium" className="text-2xl" /></span>
          </div>
        </div>

        {/* Độ hoàn thiện */}
        {profile && (
          <div className="relative mt-6 border-t border-luna-line/60 pt-5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className={`flex items-center gap-2 ${percent === 100 ? 'text-luna-success' : 'text-luna-primary-soft'}`}>
                <Icon name={percent === 100 ? 'verified_user' : 'warning'} className="text-lg" />
                {percent === 100 ? 'Hồ sơ đầy đủ thông tin.' : <>Còn thiếu: {missing.join(', ')}.</>}
              </span>
              <span className="luna-num font-bold text-luna-text">{percent}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-luna-elevated" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Độ hoàn thiện hồ sơ">
              <div className={`h-full rounded-full transition-all ${percent === 100 ? 'bg-luna-success' : 'bg-luna-primary'}`} style={{ width: `${percent}%` }} />
            </div>
          </div>
        )}
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-12">
        <div className="flex flex-col gap-6 xl:col-span-8">
          {/* 01 — Cá nhân */}
          <Panel>
            <SectionTitle index="01" title="Thông tin cá nhân" text="Dùng cho liên hệ, giao hàng và hoá đơn." />
            <form onSubmit={save} className="flex flex-col gap-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Họ và tên" icon="badge">
                  <input required maxLength={150} disabled={!profile} className={`${inputCls} pl-10`} value={draft.fullName} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} />
                </Field>
                <Field label="Ngày sinh" icon="calendar_today">
                  <input type="date" disabled={!profile} className={`${inputCls} luna-num pl-10 [color-scheme:dark]`} value={draft.birthDate} onChange={(e) => setDraft({ ...draft, birthDate: e.target.value })} />
                </Field>
                <div>
                  <span className={labelCls}>Giới tính</span>
                  <div role="radiogroup" aria-label="Giới tính" className="flex gap-1 rounded-luna-sm border border-luna-line bg-luna-surface/80 p-1">
                    {GENDERS.map((g) => (
                      <button
                        key={g.value || 'none'}
                        type="button"
                        role="radio"
                        aria-checked={draft.gender === g.value}
                        disabled={!profile}
                        onClick={() => setDraft({ ...draft, gender: g.value })}
                        className={`flex-1 whitespace-nowrap rounded-md px-1 py-1.5 text-xs font-medium transition-colors ${draft.gender === g.value ? 'bg-luna-primary text-luna-on-primary' : 'text-luna-body hover:bg-luna-elevated hover:text-luna-text'}`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
                <Field label="Số điện thoại" icon="phone_iphone">
                  <input type="tel" inputMode="tel" required disabled={!profile} className={`${inputCls} luna-num pl-10`} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
                </Field>
                <Field label="Tên đăng nhập" icon="lock" locked>
                  <input readOnly className={`${inputCls} pl-10`} value={profile?.user_name ?? ''} />
                </Field>
                <Field label="Email liên kết" icon="lock" locked>
                  <input readOnly className={`${inputCls} pl-10`} value={profile?.user_mail ?? ''} />
                </Field>
              </div>

              <p className="flex items-start gap-2 rounded-luna-sm border border-luna-line bg-luna-card/70 p-3 text-xs leading-relaxed text-luna-body">
                <Icon name="security" className="shrink-0 text-base text-luna-primary" />
                Tên đăng nhập và email gắn với tài khoản nên không đổi được ở đây.
              </p>

              {saveError && <Banner tone="alert" icon="error">{saveError}</Banner>}
              {notice && !dirty && <Banner tone="ok" icon="check_circle">{notice}</Banner>}

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button type="button" disabled={!dirty || saving} onClick={() => { setDraft(original); setSaveError('') }} className={btnGhost}>Khôi phục</button>
                <button type="submit" disabled={!dirty || saving} className={btnPrimary}>{saving ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
              </div>
            </form>
          </Panel>

          {/* 02 — Sổ địa chỉ */}
          <BuyerAddressBook addresses={addresses} loading={addrLoading} error={addrError} onChanged={reloadAddresses} />
        </div>

        {/* Cột phải */}
        <aside className="flex flex-col gap-6 xl:col-span-4">
          <Panel>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="stars" className="text-lg text-luna-primary" />Đánh giá từ giao dịch</span>
              <span className="luna-num text-xs text-luna-body">{profile?.review_count ?? 0} đánh giá</span>
            </div>
            <div className="mt-5 flex items-center gap-5">
              <RatingRing value={rating} />
              <div className="flex flex-col gap-1 text-sm">
                <span className="flex gap-0.5 text-luna-primary" aria-label={rating != null ? `${rating.toFixed(1)} trên 5 sao` : 'Chưa có đánh giá'}>
                  {Array.from({ length: 5 }, (_, i) => <Icon key={i} name="star" className={`text-lg [font-variation-settings:'FILL'_1] ${rating != null && i < Math.round(rating) ? '' : 'text-luna-line'}`} />)}
                </span>
                <span className="text-luna-body">{rating != null ? 'Tính từ đánh giá của các giao dịch đã hoàn tất.' : 'Chưa có đánh giá nào.'}</span>
              </div>
            </div>
          </Panel>

          <Panel>
            <span className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="support_agent" className="text-lg text-luna-primary" />Cần hỗ trợ?</span>
            <p className="mt-2 text-sm leading-relaxed text-luna-body">Xem hướng dẫn đặt cọc, đấu giá và thanh toán, hoặc tìm hiểu thêm về Luna Cyana.</p>
            <div className="mt-4 flex flex-col gap-2">
              <Link to="/huong-dan" className={btnGhost}><Icon name="help_center" className="text-base" />Hướng dẫn & trợ giúp</Link>
              <Link to="/gioi-thieu" className={btnGhost}><Icon name="info" className="text-base" />Giới thiệu Luna Cyana</Link>
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  )
}

function Field({ label, icon, locked, children }: { label: string; icon: string; locked?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>
        {label}
        {locked && <span className="flex items-center gap-0.5 normal-case tracking-normal text-luna-muted"><Icon name="lock" className="text-xs" />Không đổi được</span>}
      </span>
      <span className="relative block">
        <Icon name={icon} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
        {children}
      </span>
    </label>
  )
}

/** Vòng tròn điểm uy tín (thang 5) */
function RatingRing({ value }: { value: number | null }) {
  const r = 34
  const c = 2 * Math.PI * r
  const pct = value != null ? Math.max(0, Math.min(1, value / 5)) : 0
  return (
    <div className="relative size-24 shrink-0">
      <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="6" className="stroke-luna-elevated" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="6" strokeLinecap="round" className="stroke-luna-primary transition-all" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <span className="luna-num text-2xl font-bold leading-none text-luna-text">{value != null ? value.toFixed(1) : '—'}<span className="block text-[10px] font-medium text-luna-body">/ 5</span></span>
      </div>
    </div>
  )
}
