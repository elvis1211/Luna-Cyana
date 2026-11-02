import { Icon } from '../common/Icon'
import type { ProfileTab } from './types'

interface ProfileSidebarNavProps {
  activeTab: ProfileTab
  onSelectTab: (tab: ProfileTab) => void
}

export function ProfileSidebarNav({ activeTab, onSelectTab }: ProfileSidebarNavProps) {
  return (
    <aside className="lg:col-span-4">
      <div className="rounded-lg border border-[#1b2740] bg-[#111a2e] p-2.5 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1b2740]/60 px-3 py-3">
          <span className="font-mono-code text-xs uppercase tracking-[2px] text-[#ab9d84]">
            ACCOUNT SECTIONS
          </span>
          <span className="font-mono-code rounded-xs border border-[#e8a92e]/20 bg-[#e8a92e]/10 px-2 py-0.5 text-xs text-[#e8a92e]">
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
                ? 'border-l-4 border-[#e8a92e] bg-[#e8a92e]/12 text-white'
                : 'text-[#ab9d84] hover:bg-white/5 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <Icon
                name="badge"
                className={`text-base ${activeTab === 'personal' ? 'text-[#e8a92e]' : 'text-[#ab9d84]'}`}
              />
              <span className="font-inter text-sm font-medium">Personal Information</span>
            </div>
            <Icon
              name="chevron_right"
              className={`text-sm ${activeTab === 'personal' ? 'text-[#e8a92e]' : 'text-[#4a5570]'}`}
            />
          </button>

          {/* Tab 2: Address Book */}
          <button
            type="button"
            onClick={() => onSelectTab('address')}
            className={`flex w-full items-center justify-between rounded-md px-4 py-3 text-left transition ${
              activeTab === 'address'
                ? 'border-l-4 border-[#e8a92e] bg-[#e8a92e]/12 text-white'
                : 'text-[#ab9d84] hover:bg-white/5 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <Icon
                name="menu_book"
                className={`text-base ${activeTab === 'address' ? 'text-[#e8a92e]' : 'text-[#ab9d84]'}`}
              />
              <span className="font-inter text-sm font-medium">Address Book</span>
            </div>
            <span className="font-mono-code rounded-xs bg-[#1b2740] px-1.5 py-0.5 text-xs text-[#ab9d84]">
              2
            </span>
          </button>

          {/* Tab 3: Security & Passwords */}
          <button
            type="button"
            onClick={() => onSelectTab('security')}
            className={`flex w-full items-center justify-between rounded-md px-4 py-3 text-left transition ${
              activeTab === 'security'
                ? 'border-l-4 border-[#e8a92e] bg-[#e8a92e]/12 text-white'
                : 'text-[#ab9d84] hover:bg-white/5 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <Icon
                name="lock"
                className={`text-base ${activeTab === 'security' ? 'text-[#e8a92e]' : 'text-[#ab9d84]'}`}
              />
              <span className="font-inter text-sm font-medium">Security &amp; Passwords</span>
            </div>
            <span className="size-1.5 rounded-full bg-[#e8a92e]" />
          </button>

          {/* Tab 4: Notifications & Reputation */}
          <button
            type="button"
            onClick={() => onSelectTab('notifications')}
            className={`flex w-full items-center justify-between rounded-md px-4 py-3 text-left transition ${
              activeTab === 'notifications'
                ? 'border-l-4 border-[#e8a92e] bg-[#e8a92e]/12 text-white'
                : 'text-[#ab9d84] hover:bg-white/5 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <Icon
                name="military_tech"
                className={`text-base ${activeTab === 'notifications' ? 'text-[#e8a92e]' : 'text-[#ab9d84]'}`}
              />
              <div className="flex flex-col">
                <span className="font-inter text-sm font-medium">Notifications &amp;</span>
                <span className="font-inter -mt-1 text-sm font-medium">Reputation</span>
              </div>
            </div>
            <span className="font-mono-code text-xs text-[#e8a92e]">82/100</span>
          </button>
        </nav>

        {/* Private Collector Desk Concierge Line */}
        <div className="mt-4 border-t border-[#1b2740] px-2 pt-4">
          <span className="font-mono-code text-xs uppercase tracking-[1px] text-[#ab9d84]">
            PRIVATE COLLECTOR DESK
          </span>
          <div className="mt-2 rounded-xs border border-[#1b2740]/80 bg-[#0a1120]/60 p-3">
            <p className="font-display text-xs italic text-white">Dedicated Officer</p>
            <p className="font-inter text-xs text-[#ab9d84]">Claire Beaumont, Geneva</p>
            <a
              href="mailto:concierge@nexus-auctions.ch"
              className="font-inter mt-1.5 flex items-center gap-1.5 text-xs text-[#e8a92e] transition hover:underline"
            >
              <Icon name="mail" className="text-xs text-[#e8a92e]" />
              <span>Contact Representative</span>
            </a>
          </div>
        </div>
      </div>
    </aside>
  )
}
