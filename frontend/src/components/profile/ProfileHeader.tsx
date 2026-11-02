import { Icon } from '../common/Icon'

interface ProfileHeaderProps {
  onReset: () => void
  errorMessage: string | null
  onDismissError: () => void
}

export function ProfileHeader({ onReset, errorMessage, onDismissError }: ProfileHeaderProps) {
  return (
    <>
      {/* Page Title Header */}
      <section className="mb-10 flex flex-col justify-between gap-6 border-b border-[#1b2740] pb-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <span className="font-mono-code text-xs uppercase tracking-[2.75px] text-[#e8a92e]">
            CLIENT PORTAL &amp; PREFERENCES
          </span>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Edit Profile
          </h1>
          <p className="font-inter mt-2 text-sm font-light leading-relaxed text-[#ab9d84]">
            Manage your personal information, delivery addresses, security credentials, and auction notification alerts.
          </p>
        </div>

        {/* Quick Action / Status indicator */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-2 rounded-xs border border-[#1b2740] bg-[#0b1324] px-4 py-2 text-xs font-medium text-[#ab9d84] transition hover:border-[#2b3a58] hover:text-white"
          >
            <Icon name="replay" className="text-[13px] text-[#ab9d84]" />
            <span>Reset All</span>
          </button>

          <span className="h-6 w-px bg-[#1b2740]" />

          <div className="flex items-center gap-2 rounded-full border border-[#1b2740] bg-[#111a2e] px-3.5 py-1.5">
            <span className="size-2 rounded-full bg-[#8fbf7a]" />
            <span className="font-mono-code text-xs font-medium text-[#8fbf7a]">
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
            type="button"
            onClick={onDismissError}
            className="text-xs text-red-400 hover:text-red-200"
          >
            Dismiss
          </button>
        </div>
      )}
    </>
  )
}
