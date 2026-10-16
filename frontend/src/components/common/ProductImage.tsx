import { useState } from 'react'

/**
 * Ảnh sản phẩm phủ kín khung cha (khung cha cần `relative` + `overflow-hidden`).
 * Không có ảnh hoặc ảnh lỗi -> không render gì, để nền gradient bên dưới lộ ra.
 */
export function ProductImage({ src, alt = '' }: { src?: string | null; alt?: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return null
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="absolute inset-0 size-full object-cover object-center"
    />
  )
}
