import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { useAuth } from '../state/authStore'

interface BuyerProfileState {
  fullName: string
  dateOfBirth: string
  gender: 'MALE' | 'FEMALE' | 'OTHER'
  phonePrefix: string
  phoneNumber: string
  email: string
  address: string
  memberId: string
  role: string
  lastSaved: string
  avatarUrl: string | null
}

const INITIAL_STATE: BuyerProfileState = {
  fullName: 'Nguyen Van A',
  dateOfBirth: '01/01/2000',
  gender: 'MALE',
  phonePrefix: '+44',
  phoneNumber: '0900000000',
  email: 'a@example.com',
  address: 'Ho Chi Minh City',
  memberId: 'u_001',
  role: 'USER',
  lastSaved: 'October 24, 2026 – 14:32 GMT',
  avatarUrl: null,
}

export function BuyerProfilePage() {
  const { user } = useAuth()
  const [profile, setProfile] = useState<BuyerProfileState>({
    ...INITIAL_STATE,
    fullName: user?.user_name || INITIAL_STATE.fullName,
    email: user?.user_mail || INITIAL_STATE.email,
  })

  // Form state
  const [form, setForm] = useState<BuyerProfileState>(profile)
  const [activeTab, setActiveTab] = useState<'personal' | 'address' | 'security' | 'notifications'>('personal')
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null)
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)
  const [newEmail, setNewEmail] = useState('')

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 3500)
  }

  const isDirty =
    form.fullName !== profile.fullName ||
    form.dateOfBirth !== profile.dateOfBirth ||
    form.gender !== profile.gender ||
    form.phoneNumber !== profile.phoneNumber ||
    form.address !== profile.address ||
    form.phonePrefix !== profile.phonePrefix

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setIsLoading(true)
    setErrorMessage(null)

    setTimeout(() => {
      setIsLoading(false)
      const now = new Date()
      const formattedDate = `${now.toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} – ${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')} GMT`
      const updated = {
        ...form,
        lastSaved: formattedDate,
      }
      setProfile(updated)
      setForm(updated)
      showToast('Profile information successfully saved and synced.')
    }, 700)
  }

  const handleReset = () => {
    setForm(profile)
    setErrorMessage(null)
    showToast('All modifications have been reverted to previous state.', 'info')
  }

  // Interactive demonstrators
  const handleTestError = () => {
    setErrorMessage('Simulated Customs Rejection: Legal full name must strictly match Passport MRZ encoding.')
  }

  const handleTestSpinner = () => {
    setIsLoading(true)
    setTimeout(() => {
      setIsLoading(false)
      showToast('Background verification complete. Latency: 142ms.')
    }, 1500)
  }

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const url = URL.createObjectURL(file)
      setForm((prev) => ({ ...prev, avatarUrl: url }))
      setProfile((prev) => ({ ...prev, avatarUrl: url }))
      showToast('Avatar image updated.')
    }
  }

  return (
    <div className="relative min-h-screen w-full bg-[#0D0D0D] font-sans text-stone-200 selection:bg-[#F2C94C] selection:text-[#0D0D0D]">
      {/* Google Fonts Preload for JetBrains Mono & Inter */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap');
        .font-mono-code { font-family: 'JetBrains Mono', monospace; }
        .font-inter { font-family: 'Inter', sans-serif; }
      `}</style>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xs border border-[#F2C94C]/40 bg-[#1A1A1A] px-5 py-3 shadow-2xl backdrop-blur-md">
          <Icon
            name={toastMessage.type === 'error' ? 'error' : toastMessage.type === 'info' ? 'info' : 'check_circle'}
            className={`text-lg ${toastMessage.type === 'error' ? 'text-red-400' : 'text-[#F2C94C]'}`}
          />
          <span className="font-mono-code text-xs font-medium text-stone-100">{toastMessage.text}</span>
        </div>
      )}

      {/* ─── Tận dụng Navbar dùng chung từ folder layout ─────────────────────── */}
      <Navbar />

      {/* ─── Breadcrumb Bar ─────────────────────────────────────────────────── */}
      <div className="border-b border-[#2A2A2A] bg-[#111111]/70 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-3 text-xs lg:px-12">
          {/* Breadcrumb Links */}
          <div className="flex items-center gap-2 font-mono-code">
            <Link
              to="/buyer/home"
              className="flex items-center gap-1.5 font-inter text-xs font-medium text-[#F2C94C] transition hover:text-[#f8d773]"
            >
              <span>←</span>
              <span>Back to Dashboard</span>
            </Link>
            <span className="text-[#383838]">/</span>
            <span className="text-[#9A9A9A]">My Account</span>
            <span className="text-[#383838]">/</span>
            <span className="font-semibold uppercase tracking-[0.6px] text-white">EDIT PROFILE</span>
          </div>

          {/* Right Status Meta */}
          <div className="flex items-center gap-4 font-mono-code text-[11px]">
            <div className="flex items-center gap-1.5 text-[#9A9A9A]">
              <Icon name="verified_user" className="text-[13px] text-[#F2C94C]" />
              <span>Concierge VIP Member</span>
            </div>
            <span className="text-[#2A2A2A]">|</span>
            <span className="text-[#F2C94C]">ID: ANX-88294</span>
          </div>
        </div>
      </div>

      {/* ─── Main Content Container ─────────────────────────────────────────── */}
      <main className="mx-auto max-w-[1280px] px-6 py-10 lg:px-12">
        {/* Page Title Header */}
        <section className="mb-10 flex flex-col justify-between gap-6 border-b border-[#2A2A2A] pb-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <span className="font-mono-code text-[11px] uppercase tracking-[2.75px] text-[#F2C94C]">
              CLIENT PORTAL &amp; PREFERENCES
            </span>
            <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Edit Profile
            </h1>
            <p className="font-inter mt-2 text-sm font-light leading-relaxed text-[#9A9A9A]">
              Manage your personal information, delivery addresses, security credentials, and auction notification alerts.
            </p>
          </div>

          {/* Quick Action / Status indicator */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleReset}
              className="flex items-center gap-2 rounded-xs border border-[#2A2A2A] bg-[#141414] px-4 py-2 text-xs font-medium text-[#9A9A9A] transition hover:border-[#383838] hover:text-white"
            >
              <Icon name="replay" className="text-[13px] text-[#9A9A9A]" />
              <span>Reset All</span>
            </button>

            <span className="h-6 w-px bg-[#2A2A2A]" />

            <div className="flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#1A1A1A] px-3.5 py-1.5">
              <span className="size-2 rounded-full bg-[#34D399]" />
              <span className="font-mono-code text-[11px] font-medium text-[#34D399]">
                TIER 1 KYC VERIFIED
              </span>
            </div>
          </div>
        </section>

        {/* Error Simulation Banner */}
        {errorMessage && (
          <div className="mb-8 flex items-center justify-between rounded-xs border border-red-500/40 bg-red-950/20 px-4 py-3 text-sm text-red-200">
            <div className="flex items-center gap-2.5">
              <Icon name="warning" className="text-lg text-red-400" />
              <span className="font-inter text-xs">{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-xs text-red-400 hover:text-red-200"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ─── Main Two Column Workspace ───────────────────────────────────── */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* ── Left Column: Vertical Navigation Tabs (4 cols) ──────────────── */}
          <aside className="lg:col-span-4">
            <div className="rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] p-2.5 shadow-2xl">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#2A2A2A]/60 px-3 py-3">
                <span className="font-mono-code text-[10px] uppercase tracking-[2px] text-[#9A9A9A]">
                  ACCOUNT SECTIONS
                </span>
                <span className="font-mono-code rounded-xs border border-[#F2C94C]/20 bg-[#F2C94C]/10 px-2 py-0.5 text-[10px] text-[#F2C94C]">
                  4 Active
                </span>
              </div>

              {/* Navigation List */}
              <nav className="mt-2 space-y-1.5">
                {/* Tab 1: Personal Info */}
                <button
                  onClick={() => setActiveTab('personal')}
                  className={`flex w-full items-center justify-between rounded-md px-4 py-3 text-left transition ${
                    activeTab === 'personal'
                      ? 'border-l-4 border-[#F2C94C] bg-[#F2C94C]/12 text-white'
                      : 'text-[#9A9A9A] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <Icon
                      name="badge"
                      className={`text-base ${activeTab === 'personal' ? 'text-[#F2C94C]' : 'text-[#9A9A9A]'}`}
                    />
                    <span className="font-inter text-sm font-medium">Personal Information</span>
                  </div>
                  <Icon
                    name="chevron_right"
                    className={`text-sm ${activeTab === 'personal' ? 'text-[#F2C94C]' : 'text-[#555]'}`}
                  />
                </button>

                {/* Tab 2: Address Book */}
                <button
                  onClick={() => setActiveTab('address')}
                  className={`flex w-full items-center justify-between rounded-md px-4 py-3 text-left transition ${
                    activeTab === 'address'
                      ? 'border-l-4 border-[#F2C94C] bg-[#F2C94C]/12 text-white'
                      : 'text-[#9A9A9A] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <Icon
                      name="menu_book"
                      className={`text-base ${activeTab === 'address' ? 'text-[#F2C94C]' : 'text-[#9A9A9A]'}`}
                    />
                    <span className="font-inter text-sm font-medium">Address Book</span>
                  </div>
                  <span className="font-mono-code rounded-xs bg-[#2A2A2A] px-1.5 py-0.5 text-[10px] text-[#9A9A9A]">
                    2
                  </span>
                </button>

                {/* Tab 3: Security & Passwords */}
                <button
                  onClick={() => setActiveTab('security')}
                  className={`flex w-full items-center justify-between rounded-md px-4 py-3 text-left transition ${
                    activeTab === 'security'
                      ? 'border-l-4 border-[#F2C94C] bg-[#F2C94C]/12 text-white'
                      : 'text-[#9A9A9A] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <Icon
                      name="lock"
                      className={`text-base ${activeTab === 'security' ? 'text-[#F2C94C]' : 'text-[#9A9A9A]'}`}
                    />
                    <span className="font-inter text-sm font-medium">Security &amp; Passwords</span>
                  </div>
                  <span className="size-1.5 rounded-full bg-[#F2C94C]" />
                </button>

                {/* Tab 4: Notifications & Reputation */}
                <button
                  onClick={() => setActiveTab('notifications')}
                  className={`flex w-full items-center justify-between rounded-md px-4 py-3 text-left transition ${
                    activeTab === 'notifications'
                      ? 'border-l-4 border-[#F2C94C] bg-[#F2C94C]/12 text-white'
                      : 'text-[#9A9A9A] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <Icon
                      name="military_tech"
                      className={`text-base ${activeTab === 'notifications' ? 'text-[#F2C94C]' : 'text-[#9A9A9A]'}`}
                    />
                    <div className="flex flex-col">
                      <span className="font-inter text-sm font-medium">Notifications &amp;</span>
                      <span className="font-inter -mt-1 text-sm font-medium">Reputation</span>
                    </div>
                  </div>
                  <span className="font-mono-code text-[10px] text-[#F2C94C]">82/100</span>
                </button>
              </nav>

              {/* Private Collector Desk Concierge Line */}
              <div className="mt-4 border-t border-[#2A2A2A] px-2 pt-4">
                <span className="font-mono-code text-[10px] uppercase tracking-[1px] text-[#9A9A9A]">
                  PRIVATE COLLECTOR DESK
                </span>
                <div className="mt-2 rounded-xs border border-[#2A2A2A]/80 bg-[#0D0D0D]/60 p-3">
                  <p className="font-display text-xs italic text-white">Dedicated Officer</p>
                  <p className="font-inter text-[11px] text-[#9A9A9A]">Claire Beaumont, Geneva</p>
                  <a
                    href="mailto:concierge@nexus-auctions.ch"
                    className="font-inter mt-1.5 flex items-center gap-1.5 text-[11px] text-[#F2C94C] transition hover:underline"
                  >
                    <Icon name="mail" className="text-xs text-[#F2C94C]" />
                    <span>Contact Representative</span>
                  </a>
                </div>
              </div>
            </div>
          </aside>

          {/* ── Right Column: Tab Content Panels (8 cols) ──────────────────── */}
          <section className="lg:col-span-8">
            <div className="overflow-hidden rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] shadow-2xl">
              {/* Card Header with Read-Only Chips */}
              <div className="flex flex-col justify-between gap-4 border-b border-[#2A2A2A] bg-gradient-to-r from-[#1A1A1A] via-[#1A1A1A] to-[#252525] p-6 sm:flex-row sm:items-center sm:p-8">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">Personal Information</h2>
                  <p className="font-inter mt-1 text-sm text-[#9A9A9A]">
                    Official identification details for legal title transfer of lots won at auction.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Member ID chip */}
                  <div className="flex items-center gap-2 rounded-xs border border-[#2A2A2A] bg-[#0D0D0D] px-3 py-1.5">
                    <span className="font-mono-code text-[10px] uppercase text-[#9A9A9A]">MEMBER ID</span>
                    <span className="font-mono-code text-xs font-bold text-[#F2C94C]">{profile.memberId}</span>
                  </div>

                  {/* Role chip */}
                  <div className="flex items-center gap-1.5 rounded-xs border border-[#F2C94C]/30 bg-[#F2C94C]/12 px-3 py-1.5">
                    <Icon name="workspace_premium" className="text-xs text-[#F2C94C]" />
                    <span className="font-mono-code text-[11px] font-semibold uppercase tracking-[0.55px] text-[#F2C94C]">
                      ROLE: {profile.role}
                    </span>
                  </div>
                </div>
              </div>

              {/* Avatar & Profile Imagery Row */}
              <div className="border-b border-[#2A2A2A] bg-[#141414]/50 p-6 sm:p-8">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                  {/* Circular Avatar with Gold Frame */}
                  <div className="relative size-24 shrink-0 rounded-full border-2 border-[#F2C94C] p-1 shadow-lg">
                    <div className="size-full overflow-hidden rounded-full bg-[#111111] flex items-center justify-center">
                      {form.avatarUrl ? (
                        <img src={form.avatarUrl} alt={form.fullName} className="size-full object-cover" />
                      ) : (
                        <div className="grid size-full place-items-center bg-[#252240] text-[#7168F6]">
                          <Icon name="person" className="text-4xl text-[#F2C94C]" />
                        </div>
                      )}
                    </div>

                    {/* Camera icon trigger */}
                    <label
                      htmlFor="avatar-upload"
                      className="absolute -bottom-1 -right-1 grid size-7 cursor-pointer place-items-center rounded-full border border-[#2A2A2A] bg-[#1A1A1A] text-[#F2C94C] shadow-md transition hover:bg-[#2A2A2A]"
                      title="Upload new photo"
                    >
                      <Icon name="photo_camera" className="text-xs" />
                      <input
                        id="avatar-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarChange}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Avatar Meta */}
                  <div className="flex flex-col gap-2">
                    <h3 className="font-display text-lg font-semibold text-white">{form.fullName}</h3>
                    <p className="font-inter text-xs text-[#9A9A9A]">
                      High-resolution portrait required for physical catalog &amp; private vernissage pass.
                    </p>
                    <div className="flex items-center gap-3 pt-1 text-xs">
                      <label
                        htmlFor="avatar-upload"
                        className="cursor-pointer text-xs font-medium text-[#F2C94C] transition hover:underline"
                      >
                        Change photo
                      </label>
                      <span className="text-[#2A2A2A]">•</span>
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, avatarUrl: null }))
                          showToast('Profile photo reset.', 'info')
                        }}
                        className="text-xs text-[#EB5757] transition hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* ── 2-Column Form ────────────────────────────────────────── */}
              <form onSubmit={handleSave} className="space-y-6 p-6 sm:p-8">
                {/* Row 1: Full Name & Date of Birth */}
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  {/* Full Name */}
                  <div>
                    <label className="font-mono-code block text-[11px] uppercase tracking-[1.1px] text-[#9A9A9A]">
                      LEGAL FULL NAME *
                    </label>
                    <div className="relative mt-2">
                      <input
                        type="text"
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        required
                        className="font-inter w-full rounded-xs border border-[#2A2A2A] bg-[#111111] px-4 py-2.5 text-sm text-white outline-none transition focus:border-[#F2C94C]"
                      />
                      <Icon
                        name="badge"
                        className="pointer-events-none absolute right-3.5 top-3 text-[15px] text-[#9A9A9A]"
                      />
                    </div>
                    <span className="font-inter mt-1.5 block text-[11px] text-[#9A9A9A]">
                      Must match government passport for customs release.
                    </span>
                  </div>

                  {/* Date of Birth */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="font-mono-code block text-[11px] uppercase tracking-[1.1px] text-[#9A9A9A]">
                        DATE OF BIRTH *
                      </label>
                      <div className="flex items-center gap-1 text-[10px] text-[#27AE60]">
                        <Icon name="check_circle" className="text-xs text-[#27AE60]" />
                        <span className="font-inter font-medium">Verified (26 yrs)</span>
                      </div>
                    </div>
                    <div className="relative mt-2">
                      <input
                        type="text"
                        value={form.dateOfBirth}
                        onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                        placeholder="01/01/2000"
                        required
                        className="font-inter w-full rounded-xs border border-[#2A2A2A] bg-[#111111] px-4 py-2.5 pr-10 text-sm text-white outline-none transition focus:border-[#F2C94C]"
                      />
                      <Icon
                        name="calendar_today"
                        className="pointer-events-none absolute right-3.5 top-3 text-[15px] text-[#9A9A9A]"
                      />
                    </div>
                    <span className="font-inter mt-1.5 block text-[11px] text-[#9A9A9A]">
                      Compliant with international bidding age regulations.
                    </span>
                  </div>
                </div>

                {/* Row 2: Gender Segmented & Phone Number */}
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  {/* Gender Segmented Control */}
                  <div>
                    <label className="font-mono-code block text-[11px] uppercase tracking-[1.1px] text-[#9A9A9A]">
                      SALUTATION &amp; GENDER
                    </label>
                    <div className="mt-2 flex rounded-xs border border-[#2A2A2A] bg-[#111111] p-1">
                      {(['MALE', 'FEMALE', 'OTHER'] as const).map((g) => {
                        const isSelected = form.gender === g
                        const label = g === 'MALE' ? 'Male' : g === 'FEMALE' ? 'Female' : 'Other / Pref.'
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setForm({ ...form, gender: g })}
                            className={`flex-1 rounded-xs py-1.5 text-center font-inter text-xs transition ${
                              isSelected
                                ? 'bg-[#F2C94C] font-semibold text-[#0D0D0D] shadow-sm'
                                : 'text-[#9A9A9A] hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                    <span className="font-inter mt-1.5 block text-[11px] text-[#9A9A9A]">
                      Used for formal auction house catalogues and bespoke mailings.
                    </span>
                  </div>

                  {/* Phone Number with Verified Badge */}
                  <div>
                    <label className="font-mono-code block text-[11px] uppercase tracking-[1.1px] text-[#9A9A9A]">
                      CONTACT PHONE (BIDDING DESK) *
                    </label>
                    <div className="relative mt-2 flex items-center rounded-xs border border-[#2A2A2A] bg-[#111111]">
                      {/* Country prefix */}
                      <div className="flex items-center gap-1 border-r border-[#2A2A2A] px-3 py-2 text-xs text-[#9A9A9A]">
                        <span>{form.phonePrefix}</span>
                      </div>
                      <input
                        type="tel"
                        value={form.phoneNumber}
                        onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                        required
                        className="font-mono-code w-full bg-transparent px-3 py-2.5 text-sm text-white outline-none"
                      />
                      {/* Verified Badge */}
                      <div className="mr-2.5 flex items-center gap-1 rounded-xs border border-[#27AE60]/30 bg-[#27AE60]/15 px-2 py-0.5">
                        <Icon name="check" className="text-xs text-[#27AE60]" />
                        <span className="font-mono-code text-[10px] font-semibold tracking-wider text-[#27AE60]">
                          VERIFIED
                        </span>
                      </div>
                    </div>
                    <span className="font-inter mt-1.5 block text-[11px] text-[#9A9A9A]">
                      Changing this requires verification via OTP (SMS).
                    </span>
                  </div>
                </div>

                {/* Row 3: Email Address (Full Width) */}
                <div>
                  <label className="font-mono-code block text-[11px] uppercase tracking-[1.1px] text-[#9A9A9A]">
                    PRIMARY NOTIFICATION EMAIL *
                  </label>
                  <div className="relative mt-2 flex items-center rounded-xs border border-[#2A2A2A] bg-[#111111]">
                    <input
                      type="email"
                      value={form.email}
                      readOnly
                      className="font-mono-code w-full bg-transparent px-4 py-2.5 text-sm text-white outline-none"
                    />
                    <div className="flex items-center gap-2 pr-3">
                      <div className="flex items-center gap-1 rounded-xs border border-[#27AE60]/30 bg-[#27AE60]/15 px-2.5 py-0.5">
                        <Icon name="check" className="text-xs text-[#27AE60]" />
                        <span className="font-mono-code text-[10px] font-semibold tracking-wider text-[#27AE60]">
                          VERIFIED
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNewEmail(form.email)
                          setIsEmailModalOpen(true)
                        }}
                        className="font-mono-code rounded-xs border border-[#F2C94C]/30 bg-[#F2C94C]/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#F2C94C] transition hover:bg-[#F2C94C]/20"
                      >
                        CHANGE
                      </button>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#9A9A9A]">
                    <Icon name="lock" className="text-xs text-[#F2C94C]" />
                    <span className="font-inter">
                      Changing this requires verification via OTP sent to current address.
                    </span>
                  </div>
                </div>

                {/* Row 4: Primary Address (Full Width) */}
                <div>
                  <div className="flex items-center justify-between">
                    <label className="font-mono-code block text-[11px] uppercase tracking-[1.1px] text-[#9A9A9A]">
                      PRIMARY ADDRESS / RESIDENCE *
                    </label>
                    <span className="font-mono-code text-[10px] uppercase text-[#9A9A9A]">
                      CITY / JURISDICTION
                    </span>
                  </div>
                  <div className="relative mt-2">
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      required
                      className="font-inter w-full rounded-xs border border-[#2A2A2A] bg-[#111111] px-4 py-2.5 text-sm text-white outline-none transition focus:border-[#F2C94C]"
                    />
                    <Icon
                      name="location_city"
                      className="pointer-events-none absolute right-3.5 top-3 text-[15px] text-[#9A9A9A]"
                    />
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#9A9A9A]">
                    <Icon name="shield" className="text-xs text-[#F2C94C]" />
                    <span className="font-inter">
                      Default physical residency for tax domicile and delivery dispatch.
                    </span>
                  </div>
                </div>

                {/* Form State Demonstrator Panel (Interactive helper banner) */}
                <div className="flex flex-col justify-between gap-3 rounded-md border border-[#2A2A2A]/80 bg-[#161616] p-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2.5">
                    <span className="size-2 rounded-full bg-[#F2C94C]" />
                    <span className="font-mono-code text-[10px] uppercase tracking-wider text-[#F2C94C]">
                      INTERACTIVE PREVIEW:
                    </span>
                    <span className="font-inter text-xs text-[#9A9A9A]">
                      Try editing the fields above to enable &quot;Save Changes&quot;.
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTestError}
                      className="font-inter rounded-xs border border-[#2A2A2A] bg-[#1A1A1A] px-2.5 py-1 text-[11px] text-[#EB5757] transition hover:border-[#EB5757]/40"
                    >
                      Test Error
                    </button>
                    <button
                      type="button"
                      onClick={handleTestSpinner}
                      className="font-inter rounded-xs border border-[#2A2A2A] bg-[#1A1A1A] px-2.5 py-1 text-[11px] text-[#F2C94C] transition hover:border-[#F2C94C]/40"
                    >
                      Test Spinner
                    </button>
                    <button
                      type="button"
                      onClick={() => showToast('Sample Real-time Bid Authorization Token verified.')}
                      className="font-inter rounded-xs border border-[#2A2A2A] bg-[#1A1A1A] px-2.5 py-1 text-[11px] text-[#27AE60] transition hover:border-[#27AE60]/40"
                    >
                      Trigger Toast
                    </button>
                  </div>
                </div>

                {/* Card Footer Action Bar */}
                <div className="flex flex-col justify-between gap-4 border-t border-[#2A2A2A] pt-6 sm:flex-row sm:items-center">
                  <div className="text-xs text-[#9A9A9A]">
                    <span className="font-inter">Last saved: </span>
                    <span className="font-mono-code text-white">{profile.lastSaved}</span>
                  </div>

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={handleReset}
                      disabled={!isDirty}
                      className={`font-inter text-xs font-semibold uppercase tracking-wider transition ${
                        isDirty ? 'text-[#9A9A9A] hover:text-white' : 'cursor-not-allowed opacity-40 text-stone-600'
                      }`}
                    >
                      CANCEL
                    </button>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="font-inter flex items-center justify-center gap-2 rounded-xs bg-[#F2C94C] px-8 py-2.5 text-xs font-bold uppercase tracking-[1.2px] text-[#0D0D0D] shadow-md transition hover:bg-[#e0b940] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isLoading ? (
                        <>
                          <Icon name="progress_activity" className="animate-spin text-sm" />
                          <span>SAVING...</span>
                        </>
                      ) : (
                        <span>SAVE CHANGES</span>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </section>
        </div>
      </main>

      {/* ─── Tận dụng Footer dùng chung từ folder layout ─────────────────────── */}
      <Footer />

      {/* ─── Modal: Request Email Change ─────────────────────────────────────── */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-4">
              <h3 className="font-display text-lg font-bold text-white">Change Notification Email</h3>
              <button
                onClick={() => setIsEmailModalOpen(false)}
                className="text-stone-400 hover:text-white"
              >
                <Icon name="close" className="text-lg" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <p className="font-inter text-xs text-[#9A9A9A]">
                To maintain saleroom compliance, changing your registered email address requires one-time OTP verification.
              </p>

              <div>
                <label className="font-mono-code block text-[11px] uppercase text-[#9A9A9A]">
                  New Email Address
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="font-mono-code mt-1.5 w-full rounded-xs border border-[#2A2A2A] bg-[#111111] px-3.5 py-2 text-sm text-white outline-none focus:border-[#F2C94C]"
                />
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEmailModalOpen(false)}
                  className="rounded-xs bg-[#2A2A2A] px-4 py-2 text-xs font-medium text-stone-300 hover:bg-[#383838]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (newEmail && newEmail.includes('@')) {
                      setForm((prev) => ({ ...prev, email: newEmail }))
                      setProfile((prev) => ({ ...prev, email: newEmail }))
                      setIsEmailModalOpen(false)
                      showToast(`Verification OTP dispatched to ${newEmail}`)
                    }
                  }}
                  className="rounded-xs bg-[#F2C94C] px-5 py-2 text-xs font-bold text-[#0D0D0D] hover:bg-[#e0b940]"
                >
                  Request OTP
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
