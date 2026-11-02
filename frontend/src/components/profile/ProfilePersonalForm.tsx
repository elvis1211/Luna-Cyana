import type { FormEvent } from 'react'
import { Icon } from '../common/Icon'
import type { BuyerProfileState } from './types'

interface ProfilePersonalFormProps {
  form: BuyerProfileState
  profile: BuyerProfileState
  isDirty: boolean
  isLoading: boolean
  onFormChange: (updated: Partial<BuyerProfileState>) => void
  onSave: (e?: FormEvent) => void
  onReset: () => void
  onOpenEmailModal: () => void
  onTestError: () => void
  onTestSpinner: () => void
  onTriggerToast: () => void
}

export function ProfilePersonalForm({
  form,
  profile,
  isDirty,
  isLoading,
  onFormChange,
  onSave,
  onReset,
  onOpenEmailModal,
  onTestError,
  onTestSpinner,
  onTriggerToast,
}: ProfilePersonalFormProps) {
  return (
    <>
      {/* Card Header with Read-Only Chips */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#1b2740] bg-gradient-to-r from-[#111a2e] via-[#111a2e] to-[#1b2740] p-6 sm:flex-row sm:items-center sm:p-8">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Personal Information</h2>
          <p className="font-inter mt-1 text-sm text-[#ab9d84]">
            Official identification details for legal title transfer of lots won at auction.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Member ID chip */}
          <div className="flex items-center gap-2 rounded-xs border border-[#1b2740] bg-[#0a1120] px-3 py-1.5">
            <span className="font-mono-code text-xs uppercase text-[#ab9d84]">MEMBER ID</span>
            <span className="font-mono-code text-xs font-bold text-[#e8a92e]">{profile.memberId}</span>
          </div>

          {/* Role chip */}
          <div className="flex items-center gap-1.5 rounded-xs border border-[#e8a92e]/30 bg-[#e8a92e]/12 px-3 py-1.5">
            <Icon name="workspace_premium" className="text-xs text-[#e8a92e]" />
            <span className="font-mono-code text-xs font-semibold uppercase tracking-[0.55px] text-[#e8a92e]">
              ROLE: {profile.role}
            </span>
          </div>
        </div>
      </div>

      {/* 2-Column Form */}
      <form onSubmit={onSave} className="space-y-6 p-6 sm:p-8">
        {/* Row 1: Full Name & Date of Birth */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {/* Full Name */}
          <div>
            <label className="font-mono-code block text-xs uppercase tracking-[1.1px] text-[#ab9d84]">
              LEGAL FULL NAME *
            </label>
            <div className="relative mt-2">
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => onFormChange({ fullName: e.target.value })}
                required
                className="font-inter w-full rounded-xs border border-[#1b2740] bg-[#0a1120] px-4 py-2.5 text-sm text-white outline-none transition focus:border-[#e8a92e]"
              />
              <Icon
                name="badge"
                className="pointer-events-none absolute right-3.5 top-3 text-[15px] text-[#ab9d84]"
              />
            </div>
            <span className="font-inter mt-1.5 block text-xs text-[#ab9d84]">
              Must match government passport for customs release.
            </span>
          </div>

          {/* Date of Birth */}
          <div>
            <div className="flex items-center justify-between">
              <label className="font-mono-code block text-xs uppercase tracking-[1.1px] text-[#ab9d84]">
                DATE OF BIRTH *
              </label>
              <div className="flex items-center gap-1 text-xs text-[#8fbf7a]">
                <Icon name="check_circle" className="text-xs text-[#8fbf7a]" />
                <span className="font-inter font-medium">Verified (26 yrs)</span>
              </div>
            </div>
            <div className="relative mt-2">
              <input
                type="text"
                value={form.dateOfBirth}
                onChange={(e) => onFormChange({ dateOfBirth: e.target.value })}
                placeholder="01/01/2000"
                required
                className="font-inter w-full rounded-xs border border-[#1b2740] bg-[#0a1120] px-4 py-2.5 pr-10 text-sm text-white outline-none transition focus:border-[#e8a92e]"
              />
              <Icon
                name="calendar_today"
                className="pointer-events-none absolute right-3.5 top-3 text-[15px] text-[#ab9d84]"
              />
            </div>
            <span className="font-inter mt-1.5 block text-xs text-[#ab9d84]">
              Compliant with international bidding age regulations.
            </span>
          </div>
        </div>

        {/* Row 2: Gender Segmented & Phone Number */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {/* Gender Segmented Control */}
          <div>
            <label className="font-mono-code block text-xs uppercase tracking-[1.1px] text-[#ab9d84]">
              SALUTATION &amp; GENDER
            </label>
            <div className="mt-2 flex rounded-xs border border-[#1b2740] bg-[#0a1120] p-1">
              {(['MALE', 'FEMALE', 'OTHER'] as const).map((g) => {
                const isSelected = form.gender === g
                const label = g === 'MALE' ? 'Male' : g === 'FEMALE' ? 'Female' : 'Other / Pref.'
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onFormChange({ gender: g })}
                    className={`flex-1 rounded-xs py-1.5 text-center font-inter text-xs transition ${
                      isSelected
                        ? 'bg-[#e8a92e] font-semibold text-[#0a1120] shadow-sm'
                        : 'text-[#ab9d84] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            <span className="font-inter mt-1.5 block text-xs text-[#ab9d84]">
              Used for formal auction house catalogues and bespoke mailings.
            </span>
          </div>

          {/* Phone Number with Verified Badge */}
          <div>
            <label className="font-mono-code block text-xs uppercase tracking-[1.1px] text-[#ab9d84]">
              CONTACT PHONE (BIDDING DESK) *
            </label>
            <div className="relative mt-2 flex items-center rounded-xs border border-[#1b2740] bg-[#0a1120]">
              <div className="flex items-center gap-1 border-r border-[#1b2740] px-3 py-2 text-xs text-[#ab9d84]">
                <span>{form.phonePrefix}</span>
              </div>
              <input
                type="tel"
                value={form.phoneNumber}
                onChange={(e) => onFormChange({ phoneNumber: e.target.value })}
                required
                className="font-mono-code w-full bg-transparent px-3 py-2.5 text-sm text-white outline-none"
              />
              <div className="mr-2.5 flex items-center gap-1 rounded-xs border border-[#8fbf7a]/30 bg-[#8fbf7a]/15 px-2 py-0.5">
                <Icon name="check" className="text-xs text-[#8fbf7a]" />
                <span className="font-mono-code text-xs font-semibold tracking-wider text-[#8fbf7a]">
                  VERIFIED
                </span>
              </div>
            </div>
            <span className="font-inter mt-1.5 block text-xs text-[#ab9d84]">
              Changing this requires verification via OTP (SMS).
            </span>
          </div>
        </div>

        {/* Row 3: Email Address (Full Width) */}
        <div>
          <label className="font-mono-code block text-xs uppercase tracking-[1.1px] text-[#ab9d84]">
            PRIMARY NOTIFICATION EMAIL *
          </label>
          <div className="relative mt-2 flex items-center rounded-xs border border-[#1b2740] bg-[#0a1120]">
            <input
              type="email"
              value={form.email}
              readOnly
              className="font-mono-code w-full bg-transparent px-4 py-2.5 text-sm text-white outline-none"
            />
            <div className="flex items-center gap-2 pr-3">
              <div className="flex items-center gap-1 rounded-xs border border-[#8fbf7a]/30 bg-[#8fbf7a]/15 px-2.5 py-0.5">
                <Icon name="check" className="text-xs text-[#8fbf7a]" />
                <span className="font-mono-code text-xs font-semibold tracking-wider text-[#8fbf7a]">
                  VERIFIED
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenEmailModal}
                className="font-mono-code rounded-xs border border-[#e8a92e]/30 bg-[#e8a92e]/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#e8a92e] transition hover:bg-[#e8a92e]/20"
              >
                CHANGE
              </button>
            </div>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#ab9d84]">
            <Icon name="lock" className="text-xs text-[#e8a92e]" />
            <span className="font-inter">
              Changing this requires verification via OTP sent to current address.
            </span>
          </div>
        </div>

        {/* Row 4: Primary Address (Full Width) */}
        <div>
          <div className="flex items-center justify-between">
            <label className="font-mono-code block text-xs uppercase tracking-[1.1px] text-[#ab9d84]">
              PRIMARY ADDRESS / RESIDENCE *
            </label>
            <span className="font-mono-code text-xs uppercase text-[#ab9d84]">
              CITY / JURISDICTION
            </span>
          </div>
          <div className="relative mt-2">
            <input
              type="text"
              value={form.address}
              onChange={(e) => onFormChange({ address: e.target.value })}
              required
              className="font-inter w-full rounded-xs border border-[#1b2740] bg-[#0a1120] px-4 py-2.5 text-sm text-white outline-none transition focus:border-[#e8a92e]"
            />
            <Icon
              name="location_city"
              className="pointer-events-none absolute right-3.5 top-3 text-[15px] text-[#ab9d84]"
            />
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#ab9d84]">
            <Icon name="shield" className="text-xs text-[#e8a92e]" />
            <span className="font-inter">
              Default physical residency for tax domicile and delivery dispatch.
            </span>
          </div>
        </div>

        {/* Form State Demonstrator Panel */}
        <div className="flex flex-col justify-between gap-3 rounded-md border border-[#1b2740]/80 bg-[#0e172a] p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <span className="size-2 rounded-full bg-[#e8a92e]" />
            <span className="font-mono-code text-xs uppercase tracking-wider text-[#e8a92e]">
              INTERACTIVE PREVIEW:
            </span>
            <span className="font-inter text-xs text-[#ab9d84]">
              Try editing the fields above to enable &quot;Save Changes&quot;.
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTestError}
              className="font-inter rounded-xs border border-[#1b2740] bg-[#111a2e] px-2.5 py-1 text-xs text-[#d9714a] transition hover:border-[#d9714a]/40"
            >
              Test Error
            </button>
            <button
              type="button"
              onClick={onTestSpinner}
              className="font-inter rounded-xs border border-[#1b2740] bg-[#111a2e] px-2.5 py-1 text-xs text-[#e8a92e] transition hover:border-[#e8a92e]/40"
            >
              Test Spinner
            </button>
            <button
              type="button"
              onClick={onTriggerToast}
              className="font-inter rounded-xs border border-[#1b2740] bg-[#111a2e] px-2.5 py-1 text-xs text-[#8fbf7a] transition hover:border-[#8fbf7a]/40"
            >
              Trigger Toast
            </button>
          </div>
        </div>

        {/* Card Footer Action Bar */}
        <div className="flex flex-col justify-between gap-4 border-t border-[#1b2740] pt-6 sm:flex-row sm:items-center">
          <div className="text-xs text-[#ab9d84]">
            <span className="font-inter">Last saved: </span>
            <span className="font-mono-code text-white">{profile.lastSaved}</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onReset}
              disabled={!isDirty}
              className={`font-inter text-xs font-semibold uppercase tracking-wider transition ${
                isDirty ? 'text-[#ab9d84] hover:text-white' : 'cursor-not-allowed opacity-40 text-stone-600'
              }`}
            >
              CANCEL
            </button>

            <button
              type="submit"
              disabled={isLoading}
              className="nx-gold font-inter flex items-center justify-center gap-2 rounded-xs bg-[#e8a92e] px-8 py-2.5 text-xs font-bold uppercase tracking-[1.2px] text-[#0a1120] shadow-md transition hover:bg-[#cf8f1f] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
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
    </>
  )
}
