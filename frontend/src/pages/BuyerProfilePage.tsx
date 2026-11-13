import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AddressBook } from '../components/profile/AddressBook'
import { ProfileModal, TextField } from '../components/profile/ProfileFormParts'
import { fieldClass, labelClass } from '../components/profile/profileStyles'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { getErrorMessage } from '../services/apiError'
import { getMyProfile, updateMyProfile } from '../services/api/profileApi'
import type { UserProfile, UpdateProfilePayload } from '../types/profile'

type PersonalInfo = {
  userName: string
  fullName: string
  gender: string
  email: string
  phone: string
  birthDate: string
}

const EMPTY_PERSONAL: PersonalInfo = { userName: '', fullName: '', gender: '', email: '', phone: '', birthDate: '' }

function profileToPersonal(profile: UserProfile): PersonalInfo {
  return {
    userName: profile.user_name ?? '', fullName: profile.full_name ?? '', email: profile.user_mail ?? '',
    phone: profile.phone_number ?? '', gender: profile.gender ?? '', birthDate: profile.date_of_birth ?? '',
  }
}

function toUpdatePayload(personal: PersonalInfo): UpdateProfilePayload {
  const payload: UpdateProfilePayload = {
    full_name: personal.fullName.trim(), phone_number: personal.phone.trim(),
    gender: personal.gender ? personal.gender.toUpperCase() as 'MALE' | 'FEMALE' | 'OTHER' : null,
    date_of_birth: personal.birthDate || null,
  }
  return payload
}

function DisplayField({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return <div className={className}><p className={labelClass}>{label}</p><p className="mt-2 break-words text-[15px] text-stone-200">{value || '—'}</p></div>
}

export function BuyerProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [personal, setPersonal] = useState<PersonalInfo>(EMPTY_PERSONAL)
  const [personalDraft, setPersonalDraft] = useState<PersonalInfo>(EMPTY_PERSONAL)
  const [modal, setModal] = useState<'personal' | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let active = true
    getMyProfile().then((data) => {
      if (!active) return
      setProfile(data)
      setPersonal(profileToPersonal(data))
    }).catch((cause: unknown) => {
      if (active) setError(getErrorMessage(cause))
    }).finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [])

  const openPersonal = () => { setPersonalDraft(personal); setError(''); setModal('personal') }
  const savePersonal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsSaving(true)
    setError('')
    try {
      const updated = await updateMyProfile(toUpdatePayload(personalDraft))
      setProfile(updated)
      setPersonal(profileToPersonal(updated))
      setModal(null)
      setNotice('Đã lưu thông tin hồ sơ.')
    } catch (cause) { setError(getErrorMessage(cause)) }
    finally { setIsSaving(false) }
  }
  const name = personal.fullName || personal.userName || '—'

  return (
 <div className="min-h-screen font-sans text-stone-200 selection:bg-[#74dce5] selection:text-[#061b2a]">
      <Navbar />
      <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-10 sm:px-8 lg:px-16">
        <div className="mb-9 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div><p className="mb-2 text-xs tracking-[.22em] text-[#5fcbd6]">TÀI KHOẢN / THÔNG TIN CÁ NHÂN</p><h1 className="font-serif text-4xl text-stone-100 sm:text-5xl">Hồ sơ của tôi</h1><p className="mt-3 max-w-xl text-sm leading-relaxed text-stone-400">Quản lý thông tin cá nhân, liên hệ và địa chỉ nhận hàng.</p></div>
<button
  onClick={openPersonal}
  disabled={isLoading || !profile}
  className="inline-flex h-12 w-[256px] shrink-0 items-center justify-center gap-2 rounded-sm bg-[#74dce5] text-xs font-bold tracking-[.12em] text-black transition-colors duration-200 hover:bg-[#a3e9ef] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#74dce5] disabled:cursor-not-allowed disabled:opacity-50"
>
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    className="size-3"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 7h10M4 12h7M4 17h5" />
    <path d="m15.5 14.5 4 4M14 20l1-3.5 5.5-5.5a1.77 1.77 0 0 1 2.5 2.5L17.5 19z" />
  </svg>
  <span>SỬA HỒ SƠ</span>
</button>        </div>

        <section className="mb-10 flex flex-col gap-6 rounded-lg bg-[#0a2537] p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-lg border-2 border-[#5fcbd6] bg-[#102d40] font-serif text-2xl text-[#a3e9ef]">{name === '—' ? '—' : name.split(' ').map(part => part[0]).slice(0, 2).join('')}</div>
          <div className="min-w-0 flex-1"><h2 className="font-serif text-2xl text-stone-100">{name}</h2><p className="mt-1 text-sm text-stone-400">{personal.userName ? `@${personal.userName}` : '—'} <span className="px-2 text-[#5fcbd6]">•</span> {profile?.roles?.join(' / ') || 'Account'}</p></div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-sm bg-[#0a2537] px-4 py-2"><span aria-label="Đánh giá" className="text-sm tracking-tight">{Array.from({ length: 5 }, (_, index) => <span key={index} className={index < Math.round(Number(profile?.rating ?? 0)) ? 'text-[#74dce5]' : 'text-stone-600'}>{index < Math.round(Number(profile?.rating ?? 0)) ? '★' : '☆'}</span>)}</span><span className="text-xs text-stone-200">{profile?.rating == null ? '—' : Number(profile.rating).toFixed(1)}</span><span className="text-xs text-stone-500">•</span><span className="text-xs font-medium text-stone-400">({profile?.review_count ?? 0} REVIEWS)</span></div>
            <span className="rounded-sm bg-[#0a2537] px-4 py-2 text-xs tracking-wide text-stone-300"><span className="text-[#74dce5]">●</span> &nbsp;{profile?.email_verified ? 'EMAIL ĐÃ XÁC MINH' : 'ACCOUNT'}</span>
          </div>
        </section>

        {isLoading && <p role="status" className="mb-6 text-sm text-stone-400">Đang tải hồ sơ…</p>}
        {error && <div role="alert" className="mb-6 flex items-center justify-between rounded-md border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">{error}<button onClick={() => setError('')} aria-label="Đóng" className="rounded px-2 text-lg transition hover:bg-white/10">×</button></div>}
        {notice && <div role="status" className="mb-6 flex items-center justify-between rounded-md border border-[#135c67] bg-[#102d40] px-4 py-3 text-sm text-[#a3e9ef]">{notice}<button onClick={() => setNotice('')} aria-label="Đóng" className="px-2 text-lg">×</button></div>}

        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-2 lg:gap-10">
          <section className="flex flex-col"><div className="mb-5"><p className="mb-1 text-xs tracking-[.2em] text-[#5fcbd6]">01 — CÁ NHÂN</p><h2 className="font-serif text-2xl text-stone-100">Thông tin cá nhân</h2><p className="mt-1 text-sm text-stone-400">Thông tin liên hệ và định danh.</p></div>
            <div className="grid min-h-[400px] flex-1 grid-cols-1 content-between gap-x-8 gap-y-8 rounded-lg bg-[#0a2537] p-6 sm:grid-cols-2 sm:p-8">
              <DisplayField label="HỌ TÊN" value={personal.fullName} />
              <DisplayField label="EMAIL" value={personal.email} />
              <DisplayField label="SỐ ĐIỆN THOẠI" value={personal.phone} />
              <DisplayField label="GIỚI TÍNH" value={personal.gender} />
              <DisplayField label="NGÀY SINH" value={personal.birthDate ? new Date(`${personal.birthDate}T00:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : ''} />
              <div className="flex items-center gap-3 border-t border-[#1d4155] pt-5 text-xs text-stone-400 sm:col-span-2"><span className="text-lg text-[#5fcbd6]">♙</span><span>Thông tin định danh của tài khoản Luna Cyana</span></div>
            </div>
          </section>

          <AddressBook />
        </div>
      </main>
      <Footer />

      {modal === 'personal' && <ProfileModal title="Sửa hồ sơ" eyebrow="PERSONAL IDENTITY" onClose={() => setModal(null)} onSubmit={savePersonal} error={error} isSaving={isSaving}>
        <TextField label="Tên đăng nhập" value={personalDraft.userName} readOnly required={false} />
        <TextField label="Họ tên" value={personalDraft.fullName} onChange={(fullName) => setPersonalDraft({ ...personalDraft, fullName })} />
        <label className="block"><span className={labelClass}>Giới tính</span><select className={fieldClass} value={personalDraft.gender} onChange={(event) => setPersonalDraft({ ...personalDraft, gender: event.target.value })}><option value="">Không chọn</option><option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option></select></label>
        <TextField label="Email" type="email" value={personalDraft.email} readOnly required={false} />
        <TextField label="Số điện thoại" type="tel" value={personalDraft.phone} onChange={(phone) => setPersonalDraft({ ...personalDraft, phone })} />
        <TextField label="Ngày sinh" type="date" value={personalDraft.birthDate} onChange={(birthDate) => setPersonalDraft({ ...personalDraft, birthDate })} />
        <p className="text-xs leading-relaxed text-stone-500 sm:col-span-2">Tên đăng nhập và email gắn với tài khoản nên không đổi được ở đây.</p>
      </ProfileModal>}

    </div>
  )
}
