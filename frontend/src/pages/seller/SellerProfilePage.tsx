import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { SellerAccountTabs } from '../../components/seller/SellerAccountTabs'
import { initials } from '../../components/buyer/buyerShell'
import { Banner, PageHeader } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, labelCls, relativeDay } from '../../components/buyer/buyerStyles'
import { BuyerAddressBook } from '../../components/buyer/BuyerAddressBook'
import { Icon } from '../../components/common/Icon'
import { getErrorMessage } from '../../services/apiError'
import { getMyProfile, updateMyProfile } from '../../services/api/profileApi'
import { addressService } from '../../services/addressService'
import { sellerAuctionService } from '../../services/sellerAuctionService'
import { sellerProductService } from '../../services/sellerProductService'
import { sellerPublicService } from '../../services/sellerPublicService'
import { PHONE_RE } from '../../utils/constants'
import type { SavedAddress } from '../../types/address'
import type { UpdateProfilePayload, UserProfile } from '../../types/profile'
import type { PublicSellerProfile } from '../../types/sellerPublic'

type Gender = '' | 'MALE' | 'FEMALE' | 'OTHER'
type Draft = { fullName: string; phone: string; gender: Gender; birthDate: string }
type Stats = { approved: number | null; sold: number | null; ended: number | null; pub: PublicSellerProfile | null }

const toDraft = (p: UserProfile): Draft => ({ fullName: p.full_name ?? '', phone: p.phone_number ?? '', gender: p.gender ?? '', birthDate: p.date_of_birth ?? '' })
const toPayload = (d: Draft): UpdateProfilePayload => ({ full_name: d.fullName.trim(), phone_number: d.phone.trim(), gender: d.gender || null, date_of_birth: d.birthDate || null })
const same = (a: Draft, b: Draft) => a.fullName.trim() === b.fullName.trim() && a.phone.trim() === b.phone.trim() && a.gender === b.gender && a.birthDate === b.birthDate

/** Hồ sơ người bán (Hồ_sơ_seller.html): GET/PUT /profile/me, địa chỉ lấy hàng /user/addresses */
export function SellerAccountProfilePage() {
  return (
    <SellerLayout title="Hồ sơ người bán">
      <Profile />
    </SellerLayout>
  )
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4 py-3">
      <p className="text-[11px] uppercase tracking-wider text-luna-body">{label}</p>
      <p className="luna-num mt-0.5 text-xl font-bold text-luna-text">{value}</p>
    </div>
  )
}

function Profile() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState<Draft>({ fullName: '', phone: '', gender: '', birthDate: '' })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState('')
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [addrLoading, setAddrLoading] = useState(true)
  const [addrError, setAddrError] = useState('')
  const [stats, setStats] = useState<Stats>({ approved: null, sold: null, ended: null, pub: null })
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    getMyProfile()
      .then((p) => {
        if (!alive) return
        setProfile(p)
        setDraft(toDraft(p))
        sellerPublicService.getSellerProfile(String(p.user_id)).then((pub) => alive && setStats((s) => ({ ...s, pub })), () => {})
      })
      .catch((e) => alive && setLoadError(getErrorMessage(e)))
    addressService.listAddresses()
      .then((rows) => alive && setAddresses(rows))
      .catch((e) => alive && setAddrError(getErrorMessage(e)))
      .finally(() => alive && setAddrLoading(false))
    Promise.allSettled([
      sellerProductService.listMyProducts({ status: 'APPROVED', size: 1 }),
      sellerAuctionService.mySummary(),
      sellerAuctionService.myAuctions({ tab: 'ENDED', page: 1, size: 100 }),
    ]).then(([prod, , ended]) => {
      if (!alive) return
      const endedRows = ended.status === 'fulfilled' ? ended.value.data : null
      setStats((s) => ({
        ...s,
        approved: prod.status === 'fulfilled' ? prod.value.pagination.total_items : null,
        ended: endedRows?.length ?? null,
        sold: endedRows ? endedRows.filter((a) => a.hammer_price != null).length : null,
      }))
    })
    return () => { alive = false }
  }, [])

  const reloadAddresses = useCallback(async () => {
    setAddresses(await addressService.listAddresses())
    setAddrError('')
  }, [])

  const original = profile ? toDraft(profile) : draft
  const dirty = profile != null && !same(draft, original)
  const phoneBad = draft.phone.trim() !== '' && !PHONE_RE.test(draft.phone.trim())

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!dirty || phoneBad || !draft.fullName.trim()) return
    setSaving(true)
    setSaveError('')
    setNotice('')
    try {
      const updated = await updateMyProfile(toPayload(draft))
      setProfile(updated)
      setDraft(toDraft(updated))
      setNotice('Đã lưu thông tin người bán.')
    } catch (err) {
      setSaveError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const checks = profile
    ? [
        { ok: !!profile.full_name, label: 'tên hiển thị' },
        { ok: !!profile.phone_number, label: 'số điện thoại' },
        { ok: profile.email_verified, label: 'xác thực email' },
        { ok: addresses.length > 0, label: 'địa chỉ lấy hàng' },
        { ok: !!profile.avatar_url, label: 'ảnh đại diện' },
      ]
    : []
  const done = checks.filter((c) => c.ok).length
  const percent = checks.length ? Math.round((done / checks.length) * 100) : 0
  const missing = checks.filter((c) => !c.ok).map((c) => c.label)
  const name = profile?.full_name || profile?.user_name || '—'
  const sellerId = profile ? String(profile.user_id) : ''
  const rate = stats.ended ? Math.round(((stats.sold ?? 0) / stats.ended) * 1000) / 10 : null

  async function copyId() {
    try { await navigator.clipboard.writeText(sellerId); setCopied(true); window.setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader trail={['Kênh người bán', 'Thiết lập gian hàng', 'Hồ sơ']} title="Hồ sơ người bán" text="Quản lý thông tin gian hàng hiển thị với người mua, liên hệ và địa chỉ lấy hàng GHN." />
      <SellerAccountTabs score={stats.pub?.reputation_score ?? null} />

      {loadError && <Banner tone="alert" icon="cloud_off" title="Không tải được hồ sơ">{loadError}</Banner>}

      <section className="grid gap-6 lg:grid-cols-12">
        <div className="relative overflow-hidden rounded-luna border border-luna-line bg-gradient-to-br from-luna-elevated/80 via-luna-card to-luna-surface p-6 lg:col-span-8">
          <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-luna-primary/10 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="relative shrink-0">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="size-20 rounded-full object-cover ring-2 ring-luna-primary/60 ring-offset-4 ring-offset-luna-card" />
              ) : (
                <span className="grid size-20 place-items-center rounded-full bg-luna-elevated text-2xl font-semibold text-luna-primary ring-2 ring-luna-primary/60 ring-offset-4 ring-offset-luna-card" aria-hidden="true">{name === '—' ? '—' : initials(name)}</span>
              )}
              {profile?.email_verified && <span className="absolute -bottom-1 -right-1 grid size-7 place-items-center rounded-full border-2 border-luna-card bg-luna-primary text-luna-on-primary" title="Email đã xác thực"><Icon name="verified" className="text-base" /></span>}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-semibold text-luna-text">{name}</h2>
              <span className="mt-1 inline-block rounded-full bg-luna-elevated px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-luna-primary">NGƯỜI BÁN</span>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-luna-body">
                <span className="flex items-center gap-1"><Icon name="mail" className="text-sm" />{profile?.user_mail ?? '—'}{profile?.email_verified && <span className="text-luna-success"> ✓ Đã xác thực</span>}</span>
                <span className="flex items-center gap-1"><Icon name="call" className="text-sm" />{profile?.phone_number || 'Chưa có số điện thoại'}</span>
                {stats.pub?.member_since && <span className="flex items-center gap-1"><Icon name="calendar_month" className="text-sm" />Người bán từ {relativeDay(stats.pub.member_since)}</span>}
              </p>
            </div>
          </div>
          <div className="relative mt-6 grid grid-cols-3 gap-3">
            <Metric label="Sản phẩm đã duyệt" value={stats.approved ?? '—'} />
            <Metric label="Phiên bán được" value={stats.sold ?? '—'} />
            <Metric label="Tỷ lệ bán thành công" value={rate != null ? `${rate.toLocaleString('vi-VN')}%` : '—'} />
          </div>
        </div>

        <div className={`flex flex-col gap-3 rounded-luna border p-6 lg:col-span-4 ${percent === 100 ? 'border-luna-line bg-luna-elevated/50' : 'border-luna-danger/40 bg-luna-danger-fill/30'}`}>
          <p className="flex items-center justify-between text-sm font-semibold text-luna-text">
            <span className="flex items-center gap-2"><Icon name={percent === 100 ? 'task_alt' : 'notification_important'} className={`text-xl ${percent === 100 ? 'text-luna-primary' : 'text-luna-danger'}`} />Độ hoàn thiện hồ sơ</span>
            <span className="luna-num text-xl text-luna-primary">{percent}%</span>
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-luna-elevated" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Độ hoàn thiện hồ sơ">
            <div className={`h-full rounded-full ${percent === 100 ? 'bg-luna-primary' : 'bg-luna-danger'}`} style={{ width: `${percent}%` }} />
          </div>
          <p className="text-sm leading-relaxed text-luna-body">
            {!profile ? 'Chưa đọc được hồ sơ.' : percent === 100 ? 'Hồ sơ đầy đủ: người mua và bộ phận thẩm định thấy rõ thông tin gian hàng của bạn.' : <>Còn thiếu: <span className="text-luna-text">{missing.join(', ')}</span>. Thiếu số điện thoại hoặc địa chỉ lấy hàng sẽ không tạo được vận đơn GHN.</>}
          </p>
          {sellerId && <Link to={`/nguoi-ban/${encodeURIComponent(sellerId)}`} className={`${btnGhost} mt-auto justify-center`}><Icon name="storefront" className="text-base" />Xem trang cửa hàng công khai</Link>}
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6 lg:col-span-7">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="store" className="text-xl text-luna-primary" />Thông tin gian hàng</h2>
          <p className="mb-5 text-sm text-luna-body">Tên hiển thị xuất hiện trên trang cửa hàng và các phiên đấu giá của bạn.</p>
          {notice && <div className="mb-4"><Banner tone="ok" icon="check_circle">{notice}</Banner></div>}
          {saveError && <div className="mb-4"><Banner tone="alert" icon="error">{saveError}</Banner></div>}
          <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className={labelCls}>Tên hiển thị *</span>
              <input value={draft.fullName} maxLength={100} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} className={`${inputCls} ${!draft.fullName.trim() && profile ? '!border-luna-danger' : ''}`} />
            </label>
            <label>
              <span className={labelCls}>Mã người bán</span>
              <span className="flex gap-2">
                <input value={sellerId} readOnly className={`${inputCls} luna-num cursor-default text-luna-body`} />
                <button type="button" onClick={() => void copyId()} disabled={!sellerId} className={`${btnGhost} shrink-0`}><Icon name={copied ? 'check' : 'content_copy'} className="text-base" />{copied ? 'Đã chép' : 'Chép'}</button>
              </span>
            </label>
            <label>
              <span className={labelCls}>Số điện thoại</span>
              <input type="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className={`${inputCls} ${phoneBad ? '!border-luna-danger' : ''}`} autoComplete="tel" />
              {phoneBad && <span className="mt-1 block text-xs text-luna-danger">Số điện thoại gồm 10 số, bắt đầu bằng 0 hoặc +84.</span>}
            </label>
            <label>
              <span className={labelCls}>Email</span>
              <input value={profile?.user_mail ?? ''} readOnly className={`${inputCls} cursor-default text-luna-body`} />
            </label>
            <label>
              <span className={labelCls}>Ngày sinh</span>
              <input type="date" value={draft.birthDate} onChange={(e) => setDraft({ ...draft, birthDate: e.target.value })} className={inputCls} />
            </label>
            {stats.pub?.bio && (
              <div className="sm:col-span-2">
                <span className={labelCls}>Giới thiệu gian hàng</span>
                <p className="rounded-luna-sm border border-luna-line bg-luna-surface/50 p-3 text-sm leading-relaxed text-luna-body">{stats.pub.bio}</p>
              </div>
            )}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" disabled={!dirty || saving} onClick={() => profile && setDraft(toDraft(profile))} className={btnGhost}>Huỷ bỏ</button>
              <button type="submit" disabled={!dirty || saving || phoneBad || !draft.fullName.trim()} className={btnPrimary}><Icon name="save" className="text-base" />{saving ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
            </div>
          </form>
        </section>

        <div className="min-w-0 lg:col-span-5">
          <BuyerAddressBook addresses={addresses} loading={addrLoading} error={addrError} onChanged={reloadAddresses} index="" title="Địa chỉ lấy hàng GHN" text="Bưu tá GHN tới lấy hàng tại địa chỉ mặc định khi bạn tạo vận đơn." usage="Dùng khi tạo vận đơn" />
        </div>
      </div>
    </div>
  )
}
