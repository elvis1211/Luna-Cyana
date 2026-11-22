import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Icon } from '../../common/Icon'
import { useNow } from '../../../hooks/useNow'
import { pad2 } from '../../../utils/format'

export interface EvidenceFile {
  blob: Blob
  url: string
  /** Độ dài video (giây), chỉ có khi ghi trực tiếp */
  seconds?: number
  name: string
}

const MAX_VIDEO_BYTES = 500 * 1024 * 1024
const MAX_PHOTOS = 8

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null
  return ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB`
const mmss = (s: number) => `${pad2(Math.floor(s / 60))}:${pad2(Math.floor(s % 60))}`

/**
 * Khung quay bằng chứng bóc hộp: camera của thiết bị, ghi video, chụp ảnh, phóng to soi chi tiết.
 * Không mở được camera thì cho tải video quay từ thiết bị khác.
 */
export function EvidenceCamera({
  disabled,
  video,
  photos,
  onVideo,
  onPhoto,
  onRemovePhoto,
}: {
  disabled: boolean
  video: EvidenceFile | null
  photos: EvidenceFile[]
  onVideo: (file: EvidenceFile | null) => void
  onPhoto: (file: EvidenceFile) => void
  onRemovePhoto: (index: number) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [opening, setOpening] = useState(false)
  const [camError, setCamError] = useState<string | null>(null)
  const [recordStart, setRecordStart] = useState<number | null>(null)
  const [zoom, setZoom] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const now = useNow(500)

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream
  }, [stream])

  // Tắt camera khi rời màn hoặc đổi kiện
  useEffect(
    () => () => {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
      stream?.getTracks().forEach((t) => t.stop())
    },
    [stream],
  )

  async function openCamera() {
    setOpening(true)
    setCamError(null)
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported')
      setStream(await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false }))
    } catch (cause) {
      const name = cause instanceof DOMException ? cause.name : ''
      setCamError(
        name === 'NotAllowedError'
          ? 'Trình duyệt chưa được cấp quyền camera. Cho phép camera ở thanh địa chỉ rồi bật lại.'
          : name === 'NotFoundError'
            ? 'Không tìm thấy camera trên thiết bị này.'
            : 'Không mở được camera. Bạn có thể tải video quay từ thiết bị khác.',
      )
    } finally {
      setOpening(false)
    }
  }

  function closeCamera() {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    stream?.getTracks().forEach((t) => t.stop())
    setStream(null)
    setZoom(false)
  }

  function startRecording() {
    if (!stream) return
    const mime = pickMime()
    if (mime == null) return setCamError('Trình duyệt này không ghi được video. Hãy tải video quay từ thiết bị khác.')
    const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
    const chunks: Blob[] = []
    const started = Date.now()
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' })
      if (video) URL.revokeObjectURL(video.url)
      onVideo({ blob, url: URL.createObjectURL(blob), seconds: (Date.now() - started) / 1000, name: 'Video bóc hộp' })
      setRecordStart(null)
    }
    recorder.start(1000)
    recorderRef.current = recorder
    setRecordStart(started)
  }

  function stopRecording() {
    recorderRef.current?.stop()
  }

  function capturePhoto() {
    const el = videoRef.current
    if (!el || !el.videoWidth || photos.length >= MAX_PHOTOS) return
    const canvas = document.createElement('canvas')
    canvas.width = el.videoWidth
    canvas.height = el.videoHeight
    canvas.getContext('2d')?.drawImage(el, 0, 0)
    canvas.toBlob((blob) => blob && onPhoto({ blob, url: URL.createObjectURL(blob), name: `Ảnh ${photos.length + 1}` }), 'image/jpeg', 0.9)
  }

  function uploadVideo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('video/')) return setFileError('Chỉ nhận tệp video.')
    if (file.size > MAX_VIDEO_BYTES) return setFileError('Video vượt quá 500 MB.')
    setFileError(null)
    if (video) URL.revokeObjectURL(video.url)
    onVideo({ blob: file, url: URL.createObjectURL(file), name: file.name })
  }

  const recording = recordStart != null
  const elapsed = recording ? (now - recordStart) / 1000 : 0

  return (
    <div className="flex flex-col gap-4">
      <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-[#010a11]">
        {stream ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`size-full object-cover transition-transform duration-300 ${zoom ? 'scale-[2.2]' : ''}`}
            />
            {recording && (
              <span className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-md bg-black/60 px-2.5 py-1 text-sm font-bold tabular-nums text-luna-danger">
                <span aria-hidden className="size-2 animate-pulse rounded-full bg-luna-danger" /> Đang ghi {mmss(elapsed)}
              </span>
            )}
            {zoom && <span className="absolute right-3 top-3 rounded-md bg-black/60 px-2.5 py-1 text-xs font-semibold text-luna-primary">Phóng to ×2,2</span>}
          </>
        ) : video ? (
          <video src={video.url} controls playsInline className="size-full bg-black object-contain" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
            <Icon name="videocam" className="text-4xl! text-luna-muted" />
            <p className="max-w-sm text-sm text-luna-body">Bật camera và bắt đầu ghi trước khi rạch tem niêm phong. Giữ hiện vật trong khung suốt quá trình bóc.</p>
            {camError && <p role="alert" className="max-w-sm text-sm text-luna-danger">{camError}</p>}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!stream ? (
          <button
            type="button"
            onClick={() => void openCamera()}
            disabled={disabled || opening}
            className="nx-gold inline-flex min-h-11 items-center gap-2 px-4 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="videocam" className="text-lg!" /> {opening ? 'Đang mở camera…' : video ? 'Quay lại video' : 'Bật camera'}
          </button>
        ) : (
          <>
            {recording ? (
              <button type="button" onClick={stopRecording} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-luna-danger px-4 text-sm font-bold text-luna-on-primary transition hover:bg-luna-danger/90">
                <Icon name="stop_circle" className="text-lg!" /> Dừng ghi
              </button>
            ) : (
              <button type="button" onClick={startRecording} disabled={disabled} className="nx-gold inline-flex min-h-11 items-center gap-2 px-4 disabled:opacity-50">
                <Icon name="radio_button_checked" className="text-lg!" /> {video ? 'Ghi lại video' : 'Bắt đầu ghi'}
              </button>
            )}
            <ToolButton icon="photo_camera" onClick={capturePhoto} disabled={disabled || photos.length >= MAX_PHOTOS}>
              Chụp ảnh bằng chứng
            </ToolButton>
            <ToolButton icon={zoom ? 'zoom_out' : 'zoom_in'} onClick={() => setZoom((z) => !z)} pressed={zoom}>
              Soi phóng to
            </ToolButton>
            <ToolButton icon="videocam_off" onClick={closeCamera} disabled={recording}>
              Tắt camera
            </ToolButton>
          </>
        )}
        {!stream && (
          <label className={`inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-luna-primary/60 ${disabled ? 'opacity-50' : 'cursor-pointer hover:border-luna-primary/40 hover:text-luna-primary'}`}>
            <Icon name="upload" className="text-lg!" /> Tải video lên
            <input type="file" accept="video/*" disabled={disabled} onChange={uploadVideo} className="sr-only" />
          </label>
        )}
      </div>
      {fileError && <p role="alert" className="text-sm text-luna-danger">{fileError}</p>}

      {(video || photos.length > 0) && (
        <div className="flex flex-col gap-2 rounded-xl bg-luna-bg/60 p-3">
          {video && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-luna-text">
              <Icon name="movie" className="text-lg! text-luna-success" />
              <b className="text-luna-text">{video.name}</b>
              <span className="tabular-nums text-luna-muted">
                {video.seconds != null && `${mmss(video.seconds)} · `}
                {mb(video.blob.size)}
              </span>
              {!disabled && !recording && (
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(video.url)
                    onVideo(null)
                  }}
                  className="ml-auto text-xs font-semibold text-luna-muted hover:text-luna-danger"
                >
                  Xoá video
                </button>
              )}
            </p>
          )}
          {photos.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Ảnh bằng chứng">
              {photos.map((p, i) => (
                <li key={p.url} className="relative">
                  <img src={p.url} alt={p.name} className="size-16 rounded-lg border border-white/10 object-cover" />
                  {!disabled && (
                    <button
                      type="button"
                      onClick={() => onRemovePhoto(i)}
                      aria-label={`Xoá ${p.name}`}
                      className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-luna-surface text-luna-body ring-1 ring-white/15 hover:text-luna-danger"
                    >
                      <Icon name="close" className="text-sm!" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function ToolButton({ icon, onClick, disabled, pressed, children }: { icon: string; onClick: () => void; disabled?: boolean; pressed?: boolean; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
        pressed ? 'border-luna-primary/60 bg-luna-primary/10 text-luna-primary' : 'border-white/10 bg-luna-card text-luna-text hover:border-luna-primary/40 hover:text-luna-primary'
      }`}
    >
      <Icon name={icon} className="text-lg!" /> {children}
    </button>
  )
}
