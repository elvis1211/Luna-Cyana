import { useRef, useState } from 'react'
import { Icon } from '../common/Icon'
import { initials } from '../buyer/buyerShell'
import { getErrorMessage } from '../../services/apiError'
import { removeAvatar, uploadAvatar } from '../../services/api/profileApi'
import { publishProfile } from '../../state/profileStore'
import type { UserProfile } from '../../types/profile'

/** Khớp giới hạn backend (ProductImageRules.MAX_FILE_BYTES) và định dạng nhận diện theo nội dung file */
const MAX_MB = 2
const ACCEPT = 'image/jpeg,image/png,image/webp'

/**
 * Ảnh đại diện trên trang hồ sơ Buyer / Seller: bấm vào ảnh (hoặc nút máy ảnh) để chọn ảnh mới, có nút gỡ ảnh.
 * Đổi xong phát hồ sơ mới cho navbar/sidebar (publishProfile) để mọi nơi cập nhật cùng lúc.
 */
export function AvatarEditor({ name, profile, onChanged }: { name: string; profile: UserProfile | null; onChanged: (p: UserProfile) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const apply = async (fn: () => Promise<UserProfile>) => {
    setBusy(true)
    setError('')
    try {
      const p = await fn()
      onChanged(p)
      publishProfile(p)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const pick = (file: File | undefined) => {
    if (input.current) input.current.value = ''
    if (!file) return
    if (!ACCEPT.split(',').includes(file.type)) return setError('Chỉ nhận ảnh JPG, PNG hoặc WebP.')
    if (file.size > MAX_MB * 1024 * 1024) return setError(`Ảnh tối đa ${MAX_MB} MB.`)
    void apply(() => uploadAvatar(file))
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button type="button" disabled={busy || !profile} onClick={() => input.current?.click()} aria-label="Đổi ảnh đại diện" title="Đổi ảnh đại diện"
        className="group relative block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-luna-primary">
        {profile?.avatar_url ? (
          <img src={profile.avatar_url} alt="" className="size-20 rounded-full object-cover ring-2 ring-luna-primary/60 ring-offset-4 ring-offset-luna-card" />
        ) : (
          <span className="grid size-20 place-items-center rounded-full bg-luna-elevated text-2xl font-semibold text-luna-primary ring-2 ring-luna-primary/60 ring-offset-4 ring-offset-luna-card" aria-hidden="true">
            {name === '—' ? '—' : initials(name)}
          </span>
        )}
        <span className="absolute inset-0 grid place-items-center rounded-full bg-luna-scrim/60 text-luna-text opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Icon name={busy ? 'hourglass_top' : 'photo_camera'} className="text-2xl" />
        </span>
        <span className="absolute -bottom-1 -left-1 grid size-7 place-items-center rounded-full border-2 border-luna-card bg-luna-elevated text-luna-primary" aria-hidden="true">
          <Icon name="photo_camera" className="text-sm!" />
        </span>
      </button>
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {profile?.avatar_url && (
        <button type="button" disabled={busy} onClick={() => void apply(removeAvatar)} className="text-[11px] text-luna-body underline-offset-2 hover:text-luna-danger hover:underline">
          Gỡ ảnh
        </button>
      )}
      {error && <p role="alert" className="max-w-40 text-center text-[11px] text-luna-danger">{error}</p>}
    </div>
  )
}
