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
    <div className="border-b border-[#1b2740] bg-[#0b1324]/50 p-6 sm:p-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        {/* Circular Avatar with Gold Frame */}
        <div className="relative size-24 shrink-0 rounded-full border-2 border-[#e8a92e] p-1 shadow-lg">
          <div className="size-full overflow-hidden rounded-full bg-[#0a1120] flex items-center justify-center">
            {avatarUrl ? (
              <img src={avatarUrl} alt={fullName} className="size-full object-cover" />
            ) : (
              <div className="grid size-full place-items-center bg-[#252240] text-[#7168F6]">
                <Icon name="person" className="text-4xl text-[#e8a92e]" />
              </div>
            )}
          </div>

          {/* Camera icon trigger */}
          <label
            htmlFor="avatar-upload"
            className="absolute -bottom-1 -right-1 grid size-7 cursor-pointer place-items-center rounded-full border border-[#1b2740] bg-[#111a2e] text-[#e8a92e] shadow-md transition hover:bg-[#1b2740]"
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
          <p className="font-inter text-xs text-[#ab9d84]">
            High-resolution portrait required for physical catalog &amp; private vernissage pass.
          </p>
          <div className="flex items-center gap-3 pt-1 text-xs">
            <label
              htmlFor="avatar-upload"
              className="cursor-pointer text-xs font-medium text-[#e8a92e] transition hover:underline"
            >
              Change photo
            </label>
            <span className="text-[#1b2740]">•</span>
            <button
              type="button"
              onClick={onAvatarReset}
              className="text-xs text-[#d9714a] transition hover:underline"
            >
              Remove
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
