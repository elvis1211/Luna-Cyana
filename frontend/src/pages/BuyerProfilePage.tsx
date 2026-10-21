import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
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

type AddressInfo = {
  receiverName: string
  receiverPhone: string
  province: string
  district: string
  ward: string
  street: string
  type: string
  isDefault: boolean
}

const EMPTY_PERSONAL: PersonalInfo = { userName: '', fullName: '', gender: '', email: '', phone: '', birthDate: '' }
const EMPTY_ADDRESS: AddressInfo = { receiverName: '', receiverPhone: '', province: '', district: '', ward: '', street: '', type: '', isDefault: true }

function profileToPersonal(profile: UserProfile): PersonalInfo {
  return {
    userName: profile.user_name ?? '', fullName: profile.full_name ?? '', email: profile.user_mail ?? '',
    phone: profile.phone_number ?? '', gender: profile.gender ?? '', birthDate: profile.date_of_birth ?? '',
  }
}

function profileToAddress(profile: UserProfile): AddressInfo {
  const address = profile.address
  return address ? {
    receiverName: address.receiver_name ?? '', receiverPhone: address.receiver_phone ?? '',
    province: address.province ?? '', district: address.district ?? '', ward: address.ward ?? '',
    street: address.street_detail ?? '', type: address.address_type ?? '', isDefault: address.is_default ?? false,
  } : EMPTY_ADDRESS
}

function toUpdatePayload(personal: PersonalInfo, address?: AddressInfo): UpdateProfilePayload {
  const payload: UpdateProfilePayload = {
    full_name: personal.fullName.trim(), phone_number: personal.phone.trim(),
    gender: personal.gender ? personal.gender.toUpperCase() as 'MALE' | 'FEMALE' | 'OTHER' : null,
    date_of_birth: personal.birthDate || null,
  }
  if (address) Object.assign(payload, {
    receiver_name: address.receiverName.trim(), receiver_phone: address.receiverPhone.trim(),
    province: address.province.trim(), district: address.district.trim(), ward: address.ward.trim(),
    street_detail: address.street.trim(), address_type: address.type.trim(), is_default: address.isDefault,
  })
  return payload
}

const fieldClass = 'mt-2 w-full rounded-md border border-[#38352d] bg-[#111] px-3.5 py-3 text-sm text-stone-100 outline-none transition placeholder:text-stone-600 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/30'
const labelClass = 'text-[10px] font-medium uppercase tracking-[.16em] text-stone-400'

function ProfileModal({ title, eyebrow, onClose, onSubmit, children, error, isSaving }: {
  title: string; eyebrow: string; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode; error: string; isSaving: boolean
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section role="dialog" aria-modal="true" aria-labelledby="profile-modal-title" className="my-auto w-full max-w-2xl overflow-hidden rounded-xl border border-[#39352a] bg-[#191919] shadow-2xl shadow-black/60">
        <header className="flex items-start justify-between border-b border-[#302e29] px-6 py-5 sm:px-8">
          <div><p className="text-[10px] tracking-[.2em] text-[#D4AF37]">{eyebrow}</p><h2 id="profile-modal-title" className="mt-1 font-serif text-2xl text-stone-100">{title}</h2><p className="mt-1 text-sm text-stone-400">Your details are used for account records and secure delivery.</p></div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-2 text-stone-400 transition hover:bg-white/5 hover:text-white"><span className="text-xl leading-none">×</span></button>
        </header>
        <form onSubmit={onSubmit}>
          {error && <p role="alert" className="mx-6 mt-5 rounded border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200 sm:mx-8">{error}</p>}
          <div className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto px-6 py-6 sm:grid-cols-2 sm:px-8">{children}</div>
          <footer className="flex flex-col-reverse gap-3 border-t border-[#302e29] px-6 py-5 sm:flex-row sm:justify-end sm:px-8">
            <button type="button" onClick={onClose} disabled={isSaving} className="rounded-md border border-[#45413a] px-5 py-3 text-xs font-semibold tracking-[.12em] text-stone-300 transition hover:border-stone-400 disabled:opacity-50">CANCEL</button>
            <button type="submit" disabled={isSaving} className="rounded-md bg-[#F2C94C] px-6 py-3 text-xs font-bold tracking-[.12em] text-[#17140b] transition hover:bg-[#ffda61] disabled:cursor-wait disabled:opacity-70">{isSaving ? 'SAVING…' : 'SAVE CHANGES'}</button>
          </footer>
        </form>
      </section>
    </div>
  )
}

function TextField({ label, value, onChange, type = 'text', required = true, readOnly = false }: { label: string; value: string; onChange?: (value: string) => void; type?: string; required?: boolean; readOnly?: boolean }) {
  return <label className="block"><span className={labelClass}>{label}</span><input className={`${fieldClass} ${readOnly ? 'cursor-not-allowed opacity-70' : ''}`} type={type} value={value} onChange={(event) => onChange?.(event.target.value)} required={required} readOnly={readOnly} /></label>
}

function DisplayField({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return <div className={className}><p className={labelClass}>{label}</p><p className="mt-2 break-words text-[15px] text-stone-200">{value || '—'}</p></div>
}

export function BuyerProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [personal, setPersonal] = useState<PersonalInfo>(EMPTY_PERSONAL)
  const [address, setAddress] = useState<AddressInfo>(EMPTY_ADDRESS)
  const [personalDraft, setPersonalDraft] = useState<PersonalInfo>(EMPTY_PERSONAL)
  const [addressDraft, setAddressDraft] = useState<AddressInfo>(EMPTY_ADDRESS)
  const [modal, setModal] = useState<'personal' | 'address' | null>(null)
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
      setAddress(profileToAddress(data))
    }).catch((cause: unknown) => {
      if (active) setError(getErrorMessage(cause))
    }).finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [])

  const openPersonal = () => { setPersonalDraft(personal); setError(''); setModal('personal') }
  const openAddress = () => { setAddressDraft(address); setError(''); setModal('address') }
  const savePersonal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsSaving(true)
    setError('')
    try {
      const updated = await updateMyProfile(toUpdatePayload(personalDraft))
      setProfile(updated)
      setPersonal(profileToPersonal(updated))
      setAddress(profileToAddress(updated))
      setModal(null)
      setNotice('Profile information saved.')
    } catch (cause) { setError(getErrorMessage(cause)) }
    finally { setIsSaving(false) }
  }
  const saveAddress = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsSaving(true)
    setError('')
    try {
      const updated = await updateMyProfile(toUpdatePayload(personal, addressDraft))
      setProfile(updated)
      setPersonal(profileToPersonal(updated))
      setAddress(profileToAddress(updated))
      setModal(null)
      setNotice('Address information saved.')
    } catch (cause) { setError(getErrorMessage(cause)) }
    finally { setIsSaving(false) }
  }
  const name = personal.fullName || personal.userName || '—'

  return (
    <div className="min-h-screen bg-[#131313] font-sans text-stone-200 selection:bg-[#F2C94C] selection:text-[#0D0D0D]">
      <Navbar />
      <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-10 sm:px-8 lg:px-16">
        <div className="mb-9 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div><p className="mb-2 text-[10px] tracking-[.22em] text-[#D4AF37]">ACCOUNT / PERSONAL DETAILS</p><h1 className="font-serif text-4xl text-stone-100 sm:text-5xl">My Profile</h1><p className="mt-3 max-w-xl text-sm leading-relaxed text-stone-400">Manage your personal identity, contact details, and delivery address.</p></div>
<button
  onClick={openPersonal}
  disabled={isLoading || !profile}
  className="inline-flex h-12 w-[256px] shrink-0 items-center justify-center gap-2 rounded-sm bg-[#F2CA50] text-[11px] font-bold tracking-[.12em] text-black transition-colors duration-200 hover:bg-[#ffda61] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2CA50] disabled:cursor-not-allowed disabled:opacity-50"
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
  <span>EDIT PROFILE</span>
</button>        </div>

        <section className="mb-10 flex flex-col gap-6 rounded-lg bg-[#1C1B1B] p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-lg border-2 border-[#D4AF37] bg-[#24221c] font-serif text-2xl text-[#e6c86e]">{name === '—' ? '—' : name.split(' ').map(part => part[0]).slice(0, 2).join('')}</div>
          <div className="min-w-0 flex-1"><h2 className="font-serif text-2xl text-stone-100">{name}</h2><p className="mt-1 text-sm text-stone-400">{personal.userName ? `@${personal.userName}` : '—'} <span className="px-2 text-[#D4AF37]">•</span> {profile?.roles?.join(' / ') || 'Account'}</p></div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-sm bg-[#202020] px-4 py-2"><span aria-label="Rating" className="text-sm tracking-tight">{Array.from({ length: 5 }, (_, index) => <span key={index} className={index < Math.round(Number(profile?.rating ?? 0)) ? 'text-[#F2CA50]' : 'text-stone-600'}>{index < Math.round(Number(profile?.rating ?? 0)) ? '★' : '☆'}</span>)}</span><span className="text-xs text-stone-200">{profile?.rating == null ? '—' : Number(profile.rating).toFixed(1)}</span><span className="text-xs text-stone-500">•</span><span className="text-[10px] font-medium text-stone-400">({profile?.review_count ?? 0} REVIEWS)</span></div>
            <span className="rounded-sm bg-[#202020] px-4 py-2 text-xs tracking-wide text-stone-300"><span className="text-[#F2CA50]">●</span> &nbsp;{profile?.email_verified ? 'VERIFIED EMAIL' : 'ACCOUNT'}</span>
          </div>
        </section>

        {isLoading && <p role="status" className="mb-6 text-sm text-stone-400">Loading profile from your account…</p>}
        {error && <div role="alert" className="mb-6 flex items-center justify-between rounded-md border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">{error}<button onClick={() => setError('')} aria-label="Dismiss" className="rounded px-2 text-lg transition hover:bg-white/10">×</button></div>}
        {notice && <div role="status" className="mb-6 flex items-center justify-between rounded-md border border-[#5a4b20] bg-[#282316] px-4 py-3 text-sm text-[#e6c86e]">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss" className="px-2 text-lg">×</button></div>}

        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-2 lg:gap-10">
          <section className="flex flex-col"><div className="mb-5"><p className="mb-1 text-[10px] tracking-[.2em] text-[#D4AF37]">01 — IDENTITY</p><h2 className="font-serif text-2xl text-stone-100">Personal Information</h2><p className="mt-1 text-sm text-stone-400">Primary contact and legal identity details.</p></div>
            <div className="grid min-h-[400px] flex-1 grid-cols-1 content-between gap-x-8 gap-y-8 rounded-lg bg-[#1C1B1B] p-6 sm:grid-cols-2 sm:p-8">
              <DisplayField label="FULL NAME" value={personal.fullName} />
              <DisplayField label="EMAIL ADDRESS" value={personal.email} />
              <DisplayField label="PHONE NUMBER" value={personal.phone} />
              <DisplayField label="GENDER" value={personal.gender} />
              <DisplayField label="DATE OF BIRTH" value={personal.birthDate ? new Date(`${personal.birthDate}T00:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : ''} />
              <div className="flex items-center gap-3 border-t border-[#302e29] pt-5 text-xs text-stone-400 sm:col-span-2"><span className="text-lg text-[#D4AF37]">♙</span><span>Identity details for your Nexus account</span></div>
            </div>
          </section>

          <section className="flex flex-col"><div className="mb-5"><p className="mb-1 text-[10px] tracking-[.2em] text-[#D4AF37]">02 — LOGISTICS</p><h2 className="font-serif text-2xl text-stone-100">Address Information</h2><p className="mt-1 text-sm text-stone-400">Default delivery and courier location.</p></div>
            <div className="flex min-h-[400px] flex-1 flex-col rounded-lg bg-[#1C1B1B] p-6 sm:p-8">
              <div className="grid flex-1 grid-cols-1 gap-x-8 gap-y-7 sm:grid-cols-2"><DisplayField label="RECEIVER NAME" value={address.receiverName} /><DisplayField label="RECEIVER PHONE" value={address.receiverPhone} /><DisplayField className="sm:col-span-2" label="STREET DETAIL" value={address.street} /><DisplayField className="sm:col-span-2" label="WARD / DISTRICT / PROVINCE" value={[address.ward, address.district, address.province].filter(Boolean).join(', ')} /><DisplayField label="ADDRESS TYPE" value={address.type} /><div><p className={labelClass}>DEFAULT ADDRESS</p><p className="mt-2 text-sm text-stone-200"><span className={address.isDefault ? 'text-[#D4AF37]' : 'text-stone-500'}>●</span> &nbsp;{address.isDefault ? 'Yes' : 'No'}</p></div></div>
              <div className="mt-auto flex justify-end border-t border-[#302e29] pt-5"><button onClick={openAddress} disabled={isLoading || !profile} className="inline-flex min-h-10 items-center gap-2 rounded px-2 text-xs font-semibold tracking-[.12em] text-[#D4AF37] transition-colors duration-200 hover:bg-[#D4AF37]/10 hover:text-[#f5d978] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-50"><span className="text-base">⊕</span> EDIT ADDRESS</button></div>
            </div>
          </section>
        </div>
      </main>
      <Footer />

      {modal === 'personal' && <ProfileModal title="Edit profile" eyebrow="PERSONAL IDENTITY" onClose={() => setModal(null)} onSubmit={savePersonal} error={error} isSaving={isSaving}>
        <TextField label="User name" value={personalDraft.userName} readOnly required={false} />
        <TextField label="Full name" value={personalDraft.fullName} onChange={(fullName) => setPersonalDraft({ ...personalDraft, fullName })} />
        <label className="block"><span className={labelClass}>Gender</span><select className={fieldClass} value={personalDraft.gender} onChange={(event) => setPersonalDraft({ ...personalDraft, gender: event.target.value })}><option value="">Not specified</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option></select></label>
        <TextField label="Email address" type="email" value={personalDraft.email} readOnly required={false} />
        <TextField label="Phone number" type="tel" value={personalDraft.phone} onChange={(phone) => setPersonalDraft({ ...personalDraft, phone })} />
        <TextField label="Date of birth" type="date" value={personalDraft.birthDate} onChange={(birthDate) => setPersonalDraft({ ...personalDraft, birthDate })} />
        <p className="text-xs leading-relaxed text-stone-500 sm:col-span-2">Username and email are managed by account credentials and cannot be changed from this profile form.</p>
      </ProfileModal>}

      {modal === 'address' && <ProfileModal title="Edit address" eyebrow="DELIVERY DETAILS" onClose={() => setModal(null)} onSubmit={saveAddress} error={error} isSaving={isSaving}>
        <TextField label="Receiver name" value={addressDraft.receiverName} onChange={(receiverName) => setAddressDraft({ ...addressDraft, receiverName })} />
        <TextField label="Receiver phone" type="tel" value={addressDraft.receiverPhone} onChange={(receiverPhone) => setAddressDraft({ ...addressDraft, receiverPhone })} />
        <TextField label="Province" value={addressDraft.province} onChange={(province) => setAddressDraft({ ...addressDraft, province })} />
        <TextField label="District" value={addressDraft.district} onChange={(district) => setAddressDraft({ ...addressDraft, district })} />
        <TextField label="Ward" value={addressDraft.ward} onChange={(ward) => setAddressDraft({ ...addressDraft, ward })} />
        <TextField label="Street / detail address" value={addressDraft.street} onChange={(street) => setAddressDraft({ ...addressDraft, street })} />
        <label className="block"><span className={labelClass}>Address type</span><select className={fieldClass} value={addressDraft.type} onChange={(event) => setAddressDraft({ ...addressDraft, type: event.target.value })}><option>Residential</option><option>Business</option><option>Vault delivery</option><option>Residential / Vault delivery</option></select></label>
        <label className="flex cursor-pointer items-center gap-3 self-end rounded-md border border-[#38352d] bg-[#111] px-4 py-3"><input type="checkbox" checked={addressDraft.isDefault} onChange={(event) => setAddressDraft({ ...addressDraft, isDefault: event.target.checked })} className="h-4 w-4 accent-[#D4AF37]" /><span className="text-sm text-stone-200">Set as default address</span></label>
      </ProfileModal>}
    </div>
  )
}
