// Ảnh trong form sản phẩm của Seller: ảnh đã tải lên (remoteUrl) hoặc file mới chọn (file + previewUrl)
/** Ảnh trong form: ảnh đã có trên máy chủ (remoteUrl) hoặc file mới chọn (file + previewUrl). */
export interface PickedImage {
  id: string
  remoteUrl: string | null
  file: File | null
  /** null với TIFF (trình duyệt không xem trước được) */
  previewUrl: string | null
}

let seq = 0
const NO_PREVIEW = /\.(tif|tiff)$/i

export function fromFile(file: File): PickedImage {
  return { id: `img-${++seq}`, remoteUrl: null, file, previewUrl: NO_PREVIEW.test(file.name) ? null : URL.createObjectURL(file) }
}

export function fromUrl(url: string): PickedImage {
  return { id: `img-${++seq}`, remoteUrl: url, file: null, previewUrl: url }
}

export function releaseImage(image: PickedImage) {
  if (image.file && image.previewUrl) URL.revokeObjectURL(image.previewUrl)
}
