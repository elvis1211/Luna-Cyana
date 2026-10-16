import { Icon } from '../common/Icon'
import type { ToastInfo } from './types'

interface ProfileToastProps {
  toast: ToastInfo | null
}

export function ProfileToast({ toast }: ProfileToastProps) {
  if (!toast) return null

  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xs border border-[#F2C94C]/40 bg-[#1A1A1A] px-5 py-3 shadow-2xl backdrop-blur-md">
      <Icon
        name={toast.type === 'error' ? 'error' : toast.type === 'info' ? 'info' : 'check_circle'}
        className={`text-lg ${toast.type === 'error' ? 'text-red-400' : 'text-[#F2C94C]'}`}
      />
      <span className="font-mono-code text-xs font-medium text-stone-100">{toast.text}</span>
    </div>
  )
}
