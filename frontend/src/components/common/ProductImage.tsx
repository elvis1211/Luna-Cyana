import { useState } from 'react'
import { Lantern } from './Lantern'

/**
 * Ảnh sản phẩm phủ kín khung cha (khung cha cần `relative` + `overflow-hidden`).
 * Không có ảnh hoặc ảnh lỗi -> treo một chiếc đèn tối giữa khung thay vì để trống.
 */
export function ProductImage({ src, alt = '' }: { src?: string | null; alt?: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <span className="absolute inset-0 grid place-items-center bg-[radial-gradient(closest-side,rgb(116_220_229/0.1),transparent)]" aria-hidden="true">
        <Lantern className="h-16 w-auto text-amber-700" />
      </span>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="absolute inset-0 size-full object-cover object-center brightness-[.92] sepia-[.1]"
    />
  )
}
