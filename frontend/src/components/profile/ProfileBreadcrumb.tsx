import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon'

interface ProfileBreadcrumbProps {
  memberId?: string
}

export function ProfileBreadcrumb({ memberId = 'ANX-88294' }: ProfileBreadcrumbProps) {
  return (
    <div className="border-b border-[#1b2740] bg-[#0a1120]/70 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-3 text-xs lg:px-12">
        {/* Breadcrumb Links */}
        <div className="flex items-center gap-2 font-mono-code">
          <Link
            to="/buyer/home"
            className="flex items-center gap-1.5 font-inter text-xs font-medium text-[#e8a92e] transition hover:text-[#f8d773]"
          >
            <span>←</span>
            <span>Back to Dashboard</span>
          </Link>
          <span className="text-[#2b3a58]">/</span>
          <span className="text-[#ab9d84]">My Account</span>
          <span className="text-[#2b3a58]">/</span>
          <span className="font-semibold uppercase tracking-[0.6px] text-white">EDIT PROFILE</span>
        </div>

        {/* Right Status Meta */}
        <div className="flex items-center gap-4 font-mono-code text-xs">
          <div className="flex items-center gap-1.5 text-[#ab9d84]">
            <Icon name="verified_user" className="text-[13px] text-[#e8a92e]" />
            <span>Concierge VIP Member</span>
          </div>
          <span className="text-[#1b2740]">|</span>
          <span className="text-[#e8a92e]">ID: {memberId}</span>
        </div>
      </div>
    </div>
  )
}
