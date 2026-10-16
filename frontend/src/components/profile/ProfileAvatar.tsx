import type { ChangeEvent } from 'react'
import { Icon } from '../common/Icon'

interface ProfileAvatarProps {
  fullName: string
  avatarUrl: string | null
  onAvatarChange: (e: ChangeEvent<HTMLInputElement>) => void
  onAvatarReset: () => void
}

export function ProfileAvatar({
  fullName,
  avatarUrl,
  onAvatarChange,
  onAvatarReset,
}: ProfileAvatarProps) {
  return (
    <div className="border-b border-[#2A2A2A] bg-[#141414]/50 p-6 sm:p-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        {/* Circular Avatar with Gold Frame */}
        <div className="relative size-24 shrink-0 rounded-full border-2 border-[#F2C94C] p-1 shadow-lg">
          <div className="size-full overflow-hidden rounded-full bg-[#111111] flex items-center justify-center">
            {avatarUrl ? (
              <img src={avatarUrl} alt={fullName} className="size-full object-cover" />
            ) : (
              <div className="grid size-full place-items-center bg-[#252240] text-[#7168F6]">
                <Icon name="person" className="text-4xl text-[#F2C94C]" />
              </div>
            )}
          </div>

          {/* Camera icon trigger */}
          <label
            htmlFor="avatar-upload"
            className="absolute -bottom-1 -right-1 grid size-7 cursor-pointer place-items-center rounded-full border border-[#2A2A2A] bg-[#1A1A1A] text-[#F2C94C] shadow-md transition hover:bg-[#2A2A2A]"
            title="Upload new photo"
          >
            <Icon name="photo_camera" className="text-xs" />
            <input
              id="avatar-upload"
              type="file"
              accept="image/*"
              onChange={onAvatarChange}
              className="hidden"
            />
          </label>
        </div>

        {/* Avatar Meta */}
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-lg font-semibold text-white">{fullName}</h3>
          <p className="font-inter text-xs text-[#9A9A9A]">
            High-resolution portrait required for physical catalog &amp; private vernissage pass.
          </p>
          <div className="flex items-center gap-3 pt-1 text-xs">
            <label
              htmlFor="avatar-upload"
              className="cursor-pointer text-xs font-medium text-[#F2C94C] transition hover:underline"
            >
              Change photo
            </label>
            <span className="text-[#2A2A2A]">•</span>
            <button
              type="button"
              onClick={onAvatarReset}
              className="text-xs text-[#EB5757] transition hover:underline"
            >
              Remove
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
