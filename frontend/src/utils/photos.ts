// Tiện ích cho khung upload ảnh ở màn Add New Item
export interface Photo {
  id: string
  file: File
  /** Object URL để xem trước; null với định dạng trình duyệt không hiển thị được (TIFF) */
  previewUrl: string | null
}

export const MAX_PHOTOS = 10 // khớp API: tối đa 10 ảnh / lần upload
export const MAX_PHOTO_MB = 25 // khớp dòng chữ trên thiết kế (API doc đang ghi 10 MB — cần thống nhất với BE)
export const PHOTO_ACCEPT = '.jpg,.jpeg,.png,.webp,.tif,.tiff'

const ALLOWED_EXT = ['jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff']
const NO_PREVIEW_EXT = ['tif', 'tiff']

const extOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

let seq = 0

/** Lý do file bị từ chối, hoặc null nếu hợp lệ. */
export function photoProblem(file: File): string | null {
  if (!ALLOWED_EXT.includes(extOf(file.name))) return `${file.name} is not a supported format`
  if (file.size > MAX_PHOTO_MB * 1024 * 1024) return `${file.name} is larger than ${MAX_PHOTO_MB} MB`
  return null
}

export function toPhoto(file: File): Photo {
  const previewable = !NO_PREVIEW_EXT.includes(extOf(file.name))
  return { id: `photo-${++seq}`, file, previewUrl: previewable ? URL.createObjectURL(file) : null }
}

export function revokePhoto(photo: Photo) {
  if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl)
}
