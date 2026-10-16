import { useState } from 'react'
import { Icon } from '../common/Icon'

interface EmailChangeModalProps {
  isOpen: boolean
  currentEmail: string
  onClose: () => void
  onSubmit: (newEmail: string) => void
}

export function EmailChangeModal({
  isOpen,
  currentEmail,
  onClose,
  onSubmit,
}: EmailChangeModalProps) {
  const [newEmail, setNewEmail] = useState(currentEmail)

  if (!isOpen) return null

  const handleSubmit = () => {
    if (newEmail && newEmail.includes('@')) {
      onSubmit(newEmail)
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-4">
          <h3 className="font-display text-lg font-bold text-white">Change Notification Email</h3>
          <button
            type="button"
            onClick={onClose}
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
              onClick={onClose}
              className="rounded-xs bg-[#2A2A2A] px-4 py-2 text-xs font-medium text-stone-300 hover:bg-[#383838]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="rounded-xs bg-[#F2C94C] px-5 py-2 text-xs font-bold text-[#0D0D0D] hover:bg-[#e0b940]"
            >
              Request OTP
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
