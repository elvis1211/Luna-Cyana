import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { useAuth } from '../state/authStore'
import {
  ProfileBreadcrumb,
  ProfileHeader,
  ProfileSidebarNav,
  ProfileAvatar,
  ProfilePersonalForm,
  EmailChangeModal,
  ProfileToast,
} from '../components/profile'
import type { BuyerProfileState, ProfileTab, ToastInfo } from '../components/profile'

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
  const [activeTab, setActiveTab] = useState<ProfileTab>('personal')
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [toastMessage, setToastMessage] = useState<ToastInfo | null>(null)
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)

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

  const handleSave = (e?: FormEvent) => {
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

  const handleAvatarChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const url = URL.createObjectURL(file)
      setForm((prev) => ({ ...prev, avatarUrl: url }))
      setProfile((prev) => ({ ...prev, avatarUrl: url }))
      showToast('Avatar image updated.')
    }
  }

  const handleAvatarReset = () => {
    setForm((prev) => ({ ...prev, avatarUrl: null }))
    showToast('Profile photo reset.', 'info')
  }

  return (
    <div className="relative min-h-screen w-full bg-[#0D0D0D] font-sans text-stone-200 selection:bg-[#F2C94C] selection:text-[#0D0D0D]">
      {/* Floating Toast Notification */}
      <ProfileToast toast={toastMessage} />

      {/* Shared Layout Header */}
      <Navbar />

      {/* Breadcrumb Navigation */}
      <ProfileBreadcrumb memberId="ANX-88294" />

      {/* Main Content Container */}
      <main className="mx-auto max-w-[1280px] px-6 py-10 lg:px-12">
        {/* Profile Title & Header */}
        <ProfileHeader
          onReset={handleReset}
          errorMessage={errorMessage}
          onDismissError={() => setErrorMessage(null)}
        />

        {/* Main Two Column Workspace */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Column: Vertical Navigation Tabs (4 cols) */}
          <ProfileSidebarNav activeTab={activeTab} onSelectTab={setActiveTab} />

          {/* Right Column: Tab Content Panels (8 cols) */}
          <section className="lg:col-span-8">
            <div className="overflow-hidden rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] shadow-2xl">
              {/* Avatar & Profile Imagery Row */}
              <ProfileAvatar
                fullName={form.fullName}
                avatarUrl={form.avatarUrl}
                onAvatarChange={handleAvatarChange}
                onAvatarReset={handleAvatarReset}
              />

              {/* Personal Information Form */}
              <ProfilePersonalForm
                form={form}
                profile={profile}
                isDirty={isDirty}
                isLoading={isLoading}
                onFormChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
                onSave={handleSave}
                onReset={handleReset}
                onOpenEmailModal={() => setIsEmailModalOpen(true)}
                onTestError={handleTestError}
                onTestSpinner={handleTestSpinner}
                onTriggerToast={() => showToast('Sample Real-time Bid Authorization Token verified.')}
              />
            </div>
          </section>
        </div>
      </main>

      {/* Shared Layout Footer */}
      <Footer />

      {/* Modal: Request Email Change */}
      <EmailChangeModal
        isOpen={isEmailModalOpen}
        currentEmail={form.email}
        onClose={() => setIsEmailModalOpen(false)}
        onSubmit={(newEmail) => {
          setForm((prev) => ({ ...prev, email: newEmail }))
          setProfile((prev) => ({ ...prev, email: newEmail }))
          showToast(`Verification OTP dispatched to ${newEmail}`)
        }}
      />
    </div>
  )
}
