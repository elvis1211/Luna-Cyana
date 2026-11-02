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
      <div className="relative w-full max-w-md rounded-lg border border-[#1b2740] bg-[#111a2e] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1b2740] pb-4">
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
          <p className="font-inter text-xs text-[#ab9d84]">
            To maintain saleroom compliance, changing your registered email address requires one-time OTP verification.
          </p>

          <div>
            <label className="font-mono-code block text-xs uppercase text-[#ab9d84]">
              New Email Address
            </label>
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="name@example.com"
              className="font-mono-code mt-1.5 w-full rounded-xs border border-[#1b2740] bg-[#0a1120] px-3.5 py-2 text-sm text-white outline-none focus:border-[#e8a92e]"
            />
          </div>

          <div className="mt-6 flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xs bg-[#1b2740] px-4 py-2 text-xs font-medium text-stone-300 hover:bg-[#2b3a58]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="nx-gold rounded-xs bg-[#e8a92e] px-5 py-2 text-xs font-bold text-[#0a1120] hover:bg-[#cf8f1f]"
            >
              Request OTP
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
