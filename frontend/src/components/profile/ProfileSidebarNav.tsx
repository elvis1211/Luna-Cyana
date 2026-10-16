import { Icon } from '../common/Icon'
import type { ProfileTab } from './types'

interface ProfileSidebarNavProps {
  activeTab: ProfileTab
  onSelectTab: (tab: ProfileTab) => void
}

export function ProfileSidebarNav({ activeTab, onSelectTab }: ProfileSidebarNavProps) {
  return (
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
            type="button"
            onClick={() => onSelectTab('personal')}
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
            type="button"
            onClick={() => onSelectTab('address')}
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
            type="button"
            onClick={() => onSelectTab('security')}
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
            type="button"
            onClick={() => onSelectTab('notifications')}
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
  )
}
