import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { WarehouseMap, WarehouseMapItem, WarehouseSlot } from '../../../types/warehouse'
import { Icon } from '../../common/Icon'
import { itemTone, kg, pickState } from './warehouseMapUi'

/*
 * Sơ đồ kho 3D bằng CSS transform (không cần thư viện 3D): mặt sàn nằm trong mặt phẳng x–y, trục z hướng lên trên.
 * Mỗi kệ có cột đứng và mặt tầng; kiện là khối hộp đặt trên tầng của nó. Kéo để xoay, nút để đặt lại góc nhìn.
 */

/** Cạnh đáy một ô (px) */
const CELL = 30
/** Chiều cao khối kiện (px) */
const BOX = 22
/** Khoảng cách giữa hai tầng (px) */
const LEVEL_GAP = 32
/** Khoảng hở giữa hai kệ trong một dãy (px) */
const RACK_GAP = 18
/** Lối đi giữa hai dãy (px) */
const AISLE = 72
/** Cạnh một ô pallet ở khu sàn (px) và chiều cao khối hàng quá tải trên pallet */
const PALLET = 48
const PALLET_BOX = 34
/** Lề sàn quanh khu kệ (px) */
const FLOOR_PAD = 46
/** Góc nhìn mặc định */
const DEFAULT_VIEW = { tilt: 58, spin: -32 }
const TILT_RANGE = [25, 80] as const
/** Phóng to tối đa khi khung rộng (tỉ lệ vừa khung) */
const MAX_SCALE = 1.6
/** Mức phóng to người dùng chỉnh thêm: nhỏ nhất / lớn nhất / mỗi lần bấm nút */
const ZOOM_RANGE = [0.5, 4] as const
const ZOOM_STEP = 1.25
/** Độ nhạy khi lăn chuột và khi chụm hai ngón trên touchpad (trình duyệt gửi wheel kèm ctrlKey) */
const WHEEL_SENSITIVITY = 0.0015
const PINCH_WHEEL_SENSITIVITY = 0.01
/** Kéo quá số px này thì coi là xoay / kéo, không phải bấm chọn ô */
const DRAG_THRESHOLD = 4

const clampZoom = (z: number) => Math.min(ZOOM_RANGE[1], Math.max(ZOOM_RANGE[0], z))
type Camera = { tilt: number; spin: number; zoom: number; x: number; y: number }
const DEFAULT_CAMERA: Camera = { ...DEFAULT_VIEW, zoom: 1, x: 0, y: 0 }

const shade = (tone: string, amount: number) => `color-mix(in oklab, ${tone}, var(--color-luna-scrim) ${amount}%)`

export function WarehouseMap3D({ map, selected, suggested, picking, onSelect }: {
  map: WarehouseMap
  selected: string | null
  suggested: string | null
  picking: WarehouseMapItem | null
  onSelect: (slot: WarehouseSlot) => void
}) {
  const [cam, setCam] = useState<Camera>(DEFAULT_CAMERA)
  /** Có hiệu ứng chuyển khi đổi góc bằng nút; tắt khi kéo, lăn, chụm để bám tay */
  const [smooth, setSmooth] = useState(true)
  const [dragging, setDragging] = useState(false)
  const camRef = useRef(cam)
  useEffect(() => { camRef.current = cam }, [cam])
  /** Các ngón / con trỏ đang chạm vào khung */
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{
    mode: 'rotate' | 'pan' | 'pinch'
    x: number
    y: number
    dist: number
    start: Camera
    moved: boolean
  } | null>(null)
  /** Cú kéo vừa rồi có di chuyển: chặn click kết thúc cú kéo chọn nhầm ô */
  const justMoved = useRef(false)
  const stage = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)

  const shelf = map.slots.filter((s) => s.kind !== 'FLOOR')
  const floor = map.slots.filter((s) => s.kind === 'FLOOR')
  const zones = [...new Set(shelf.map((s) => s.zone))]
  const racks = Math.max(...shelf.map((s) => s.rack))
  const positions = Math.max(...shelf.map((s) => s.position))
  const levels = Math.max(...shelf.map((s) => s.level))
  const rackWidth = positions * CELL
  const shelfDepth = zones.length * CELL + (zones.length - 1) * AISLE
  // Khu sàn: một hàng ô pallet sau dãy kệ cuối, cách một lối đi
  const floorY = shelfDepth + AISLE
  const palletX = (position: number) => (position - 1) * (PALLET + RACK_GAP)
  const width = Math.max(racks * rackWidth + (racks - 1) * RACK_GAP, floor.length ? palletX(floor.length) + PALLET : 0)
  const depth = floor.length ? floorY + PALLET : shelfDepth
  const rackX = (rack: number) => (rack - 1) * (rackWidth + RACK_GAP)
  const zoneY = (zone: string) => zones.indexOf(zone) * (CELL + AISLE)
  const levelZ = (level: number) => (level - 1) * LEVEL_GAP

  // Thu nhỏ cả cảnh cho vừa bề ngang khung (điện thoại)
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const fit = () => setScale(Math.min(MAX_SCALE, el.clientWidth / (width + FLOOR_PAD * 2 + 160), el.clientHeight / (depth + FLOOR_PAD * 2 + 200)))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [width, depth])

  /** Phóng to/thu nhỏ quanh một điểm (toạ độ so với tâm khung) để điểm dưới con trỏ đứng yên */
  function zoomAt(factor: number, px = 0, py = 0, animate = false) {
    setSmooth(animate)
    setCam((c) => {
      const zoom = clampZoom(c.zoom * factor)
      const k = zoom / c.zoom
      return { ...c, zoom, x: px - (px - c.x) * k, y: py - (py - c.y) * k }
    })
  }

  // Lăn chuột / chụm touchpad trên khung 3D: phóng to sơ đồ, không phóng to cả trang.
  // Phải gắn listener không passive mới chặn được hành vi mặc định của trình duyệt.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? PINCH_WHEEL_SENSITIVITY : WHEEL_SENSITIVITY))
      zoomAt(factor, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2)
    }
    // Safari trên macOS gửi gesture* cho thao tác chụm touchpad
    const stop = (e: Event) => e.preventDefault()
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', stop)
    el.addEventListener('gesturechange', stop)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', stop)
      el.removeEventListener('gesturechange', stop)
    }
  }, [])

  const local = (x: number, y: number) => {
    const r = stage.current!.getBoundingClientRect()
    return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 }
  }

  /** Bắt đầu lại cử chỉ theo số ngón đang chạm (đổi từ 1 sang 2 ngón không bị giật) */
  function begin(button = 0, shift = false) {
    const pts = [...pointers.current.values()]
    const moved = gesture.current?.moved ?? false
    if (pts.length >= 2) {
      const [a, b] = pts
      gesture.current = { mode: 'pinch', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y), start: camRef.current, moved: true }
    } else if (pts.length === 1) {
      const pan = shift || button === 1 || button === 2
      gesture.current = { mode: pan ? 'pan' : 'rotate', x: pts[0].x, y: pts[0].y, dist: 0, start: camRef.current, moved }
    } else {
      gesture.current = null
    }
  }

  function down(e: ReactPointerEvent) {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) justMoved.current = false
    begin(e.button, e.shiftKey)
  }
  function move(e: ReactPointerEvent) {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (!g) return
    if (g.mode === 'pinch') {
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const zoom = clampZoom(g.start.zoom * (dist / (g.dist || 1)))
      const k = zoom / g.start.zoom
      const p = local(g.x, g.y)
      justMoved.current = true
      setSmooth(false)
      setDragging(true)
      setCam({ ...g.start, zoom, x: p.x - (p.x - g.start.x) * k + (mid.x - g.x), y: p.y - (p.y - g.start.y) * k + (mid.y - g.y) })
      return
    }
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    if (!g.moved) {
      g.moved = true
      justMoved.current = true
      setDragging(true)
      stage.current?.setPointerCapture(e.pointerId)
    }
    setSmooth(false)
    setCam(g.mode === 'pan'
      ? { ...g.start, x: g.start.x + dx, y: g.start.y + dy }
      : { ...g.start, spin: g.start.spin + dx * 0.4, tilt: Math.min(TILT_RANGE[1], Math.max(TILT_RANGE[0], g.start.tilt - dy * 0.3)) })
  }
  function up(e: ReactPointerEvent) {
    pointers.current.delete(e.pointerId)
    if (stage.current?.hasPointerCapture(e.pointerId)) stage.current.releasePointerCapture(e.pointerId)
    begin()
    if (pointers.current.size === 0) setDragging(false)
  }
  const reset = () => { setSmooth(true); setCam(DEFAULT_CAMERA) }
  const turn = (deg: number) => { setSmooth(true); setCam((c) => ({ ...c, spin: c.spin + deg })) }

  const choose = (slot: WarehouseSlot) => {
    if (justMoved.current) return
    if (pickState(slot, picking) === 'blocked') return
    onSelect(slot)
  }

  const scene: CSSProperties = {
    width,
    height: depth,
    transformStyle: 'preserve-3d',
    transform: `translate(-50%, -50%) translate(${cam.x}px, ${cam.y}px) scale(${scale * cam.zoom}) rotateX(${cam.tilt}deg) rotateZ(${cam.spin}deg)`,
    transition: smooth && !dragging ? 'transform 400ms var(--ease-luna-out)' : 'none',
  }

  return (
    <div className="relative">
      <div
        ref={stage}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative h-[22rem] touch-none sm:h-[30rem] select-none overflow-hidden rounded-xl border border-luna-line bg-luna-bg ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{ perspective: 1600 }}
        aria-label="Sơ đồ kho 3D. Kéo để xoay, lăn chuột hoặc chụm hai ngón để phóng to; dùng chế độ 2D để thao tác bằng bàn phím."
        role="img"
      >
        <div className="absolute left-1/2 top-1/2" style={scene}>
          {/* Sàn kho */}
          <div
            className="absolute rounded-lg border border-luna-line bg-luna-surface"
            style={{ left: -FLOOR_PAD, top: -FLOOR_PAD, width: width + FLOOR_PAD * 2, height: depth + FLOOR_PAD * 2, transform: 'translateZ(-1px)' }}
          />
          {zones.map((zone) => (
            <span
              key={`label-${zone}`}
              className="absolute whitespace-nowrap text-xs font-semibold uppercase tracking-[0.12em] text-luna-muted"
              style={{ left: -FLOOR_PAD + 4, top: zoneY(zone) + CELL + 8 }}
            >
              Dãy {zone}
            </span>
          ))}
          {zones.flatMap((zone) =>
            Array.from({ length: racks }, (_, i) => i + 1).map((rack) => (
              <RackFrame key={`${zone}-${rack}`} x={rackX(rack)} y={zoneY(zone)} width={rackWidth} levels={levels} />
            )),
          )}
          {floor.length > 0 && (
            <span
              className="absolute whitespace-nowrap text-xs font-semibold uppercase tracking-[0.12em] text-luna-muted"
              style={{ left: -FLOOR_PAD + 4, top: floorY + PALLET + 8 }}
            >
              Khu sàn / pallet
            </span>
          )}
          {floor.map((s) => {
            const x = palletX(s.position)
            const pick = pickState(s, picking)
            const isSelected = selected === s.slot_code
            const isSuggested = suggested === s.slot_code
            return (
              <div key={s.slot_code}>
                {/* Tấm pallet */}
                <div
                  title={`${s.slot_code} · ${s.items.length}/${s.max_items} kiện · ${kg(s.load_kg)} / ${kg(s.max_weight_kg)}`}
                  onClick={() => choose(s)}
                  className="absolute rounded-[3px] border border-luna-muted/40"
                  style={{
                    left: x,
                    top: floorY,
                    width: PALLET,
                    height: PALLET,
                    transform: 'translateZ(1px)',
                    cursor: pick === 'blocked' ? 'not-allowed' : 'pointer',
                    background: isSuggested || (!s.item && isSelected)
                      ? 'color-mix(in oklab, var(--color-luna-primary) 55%, transparent)'
                      : pick === 'target'
                        ? 'color-mix(in oklab, var(--color-luna-primary) 22%, transparent)'
                        : 'var(--color-luna-elevated)',
                    outline: isSelected ? '2px solid var(--color-luna-text)' : pick === 'target' || isSuggested ? '1px dashed var(--color-luna-primary)' : 'none',
                    opacity: pick === 'blocked' ? 0.25 : 1,
                  }}
                />
                {s.items.map((it, i) => {
                  // Kiện trên pallet xếp theo lưới (2×2 với 4 kiện), mỗi kiện một khối
                  const cols = Math.ceil(Math.sqrt(s.max_items))
                  const cell = PALLET / cols
                  return (
                    <Box
                      key={it.inbound_id}
                      x={x + (i % cols) * cell}
                      y={floorY + Math.floor(i / cols) * cell}
                      z={0}
                      size={cell}
                      height={PALLET_BOX}
                      tone={itemTone(map.levels, it)}
                      outline={isSelected ? 'var(--color-luna-text)' : null}
                      dim={pick === 'blocked'}
                      title={`${s.slot_code} · ${it.product_name} · ${kg(it.weight_kg)} (pallet ${kg(s.load_kg)} / ${kg(s.max_weight_kg)})`}
                      onClick={() => choose(s)}
                    />
                  )
                })}
              </div>
            )
          })}
          {shelf.map((s) => {
            const x = rackX(s.rack) + (s.position - 1) * CELL
            const y = zoneY(s.zone)
            const z = levelZ(s.level)
            const pick = pickState(s, picking)
            const isSelected = selected === s.slot_code
            const isSuggested = suggested === s.slot_code
            if (s.item) {
              return (
                <Box
                  key={s.slot_code}
                  x={x}
                  y={y}
                  z={z}
                  tone={itemTone(map.levels, s.item)}
                  outline={isSelected ? 'var(--color-luna-text)' : null}
                  dim={pick === 'blocked'}
                  title={`${s.slot_code} · ${s.item.product_name} · ${kg(s.item.weight_kg)}`}
                  onClick={() => choose(s)}
                />
              )
            }
            // Ô trống: tấm phẳng trên mặt tầng, sáng lên khi là ô nhận được kiện đang chọn
            return (
              <div
                key={s.slot_code}
                title={`${s.slot_code} · trống · tối đa ${kg(s.max_weight_kg)}`}
                onClick={() => choose(s)}
                className="absolute rounded-[3px]"
                style={{
                  left: x + 3,
                  top: y + 3,
                  width: CELL - 6,
                  height: CELL - 6,
                  transform: `translateZ(${z + 1}px)`,
                  cursor: pick === 'blocked' ? 'not-allowed' : 'pointer',
                  background: isSuggested || isSelected
                    ? 'color-mix(in oklab, var(--color-luna-primary) 55%, transparent)'
                    : pick === 'target'
                      ? 'color-mix(in oklab, var(--color-luna-primary) 22%, transparent)'
                      : 'color-mix(in oklab, var(--color-luna-line) 70%, transparent)',
                  outline: isSelected ? '2px solid var(--color-luna-text)' : pick === 'target' || isSuggested ? '1px dashed var(--color-luna-primary)' : 'none',
                  opacity: pick === 'blocked' ? 0.25 : 1,
                }}
              />
            )
          })}
        </div>
      </div>
      <div className="absolute right-3 top-3 flex gap-2">
        <button
          type="button"
          onClick={() => zoomAt(1 / ZOOM_STEP, 0, 0, true)}
          disabled={cam.zoom <= ZOOM_RANGE[0]}
          aria-label="Thu nhỏ"
          className="grid size-9 place-items-center rounded-lg border border-luna-line bg-luna-surface/90 text-luna-body transition hover:border-luna-primary/50 hover:text-luna-primary disabled:opacity-40"
        >
          <Icon name="remove" className="text-lg!" />
        </button>
        <button
          type="button"
          onClick={() => zoomAt(ZOOM_STEP, 0, 0, true)}
          disabled={cam.zoom >= ZOOM_RANGE[1]}
          aria-label="Phóng to"
          className="grid size-9 place-items-center rounded-lg border border-luna-line bg-luna-surface/90 text-luna-body transition hover:border-luna-primary/50 hover:text-luna-primary disabled:opacity-40"
        >
          <Icon name="add" className="text-lg!" />
        </button>
        <button
          type="button"
          onClick={() => turn(-45)}
          aria-label="Xoay trái"
          className="grid size-9 place-items-center rounded-lg border border-luna-line bg-luna-surface/90 text-luna-body transition hover:border-luna-primary/50 hover:text-luna-primary"
        >
          <Icon name="rotate_left" className="text-lg!" />
        </button>
        <button
          type="button"
          onClick={() => turn(45)}
          aria-label="Xoay phải"
          className="grid size-9 place-items-center rounded-lg border border-luna-line bg-luna-surface/90 text-luna-body transition hover:border-luna-primary/50 hover:text-luna-primary"
        >
          <Icon name="rotate_right" className="text-lg!" />
        </button>
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-9 items-center rounded-lg border border-luna-line bg-luna-surface/90 px-3 text-xs font-semibold text-luna-body transition hover:border-luna-primary/50 hover:text-luna-primary"
        >
          Góc mặc định
        </button>
      </div>
      <p className="mt-2 text-xs text-luna-muted">Kéo để xoay, lăn chuột hoặc chụm hai ngón để phóng to, giữ Shift (hoặc chuột phải) rồi kéo để di chuyển. Bấm vào khối hàng hoặc ô trống để xem; chọn kiện trong danh sách "Kiện chưa xếp ô" để xếp.</p>
    </div>
  )
}

/** Khung kệ: 4 cột đứng và mặt từng tầng */
function RackFrame({ x, y, width, levels }: { x: number; y: number; width: number; levels: number }) {
  // Cột cao vừa tới nóc khối hàng ở tầng trên cùng
  const height = (levels - 1) * LEVEL_GAP + BOX + 4
  const post = (px: number, py: number) => (
    <div
      key={`${px}-${py}`}
      className="absolute bg-luna-muted/50"
      style={{ left: px - 1, top: py, width: height, height: 3, transformOrigin: 'left center', transform: 'rotateY(-90deg)' }}
    />
  )
  return (
    <>
      {Array.from({ length: levels }, (_, i) => (
        <div
          key={i}
          className="absolute border border-luna-muted/30 bg-luna-elevated/70"
          style={{ left: x, top: y, width, height: CELL, transform: `translateZ(${i * LEVEL_GAP}px)` }}
        />
      ))}
      {post(x, y)}
      {post(x + width, y)}
      {post(x, y + CELL - 3)}
      {post(x + width, y + CELL - 3)}
    </>
  )
}

/** Khối kiện hàng: mặt trên sáng, bốn mặt bên tối dần để thấy khối */
function Box({ x, y, z, size: cell = CELL, height = BOX, tone, outline, dim, title, onClick }: {
  x: number
  y: number
  z: number
  /** Cạnh đáy ô chứa khối (ô kệ hoặc ô pallet) và chiều cao khối */
  size?: number
  height?: number
  tone: string
  outline: string | null
  dim: boolean
  title: string
  onClick: () => void
}) {
  const inset = 3
  const size = cell - inset * 2
  const face = (style: CSSProperties, darken: number): CSSProperties => ({
    position: 'absolute',
    background: shade(tone, darken),
    outline: outline ? `2px solid ${outline}` : `1px solid ${shade(tone, 45)}`,
    outlineOffset: outline ? 0 : -1,
    // Làm mờ từng mặt: opacity < 1 trên khối cha sẽ làm phẳng cả khối 3D
    opacity: dim ? 0.3 : 1,
    ...style,
  })
  return (
    <div
      title={title}
      onClick={onClick}
      className="absolute cursor-pointer"
      style={{ left: x + inset, top: y + inset, width: size, height: size, transformStyle: 'preserve-3d', transform: `translateZ(${z + 1}px)` }}
    >
      <div style={face({ left: 0, top: 0, width: size, height: size, transform: `translateZ(${height}px)` }, 0)} />
      <div style={face({ left: 0, top: 0, width: size, height, transformOrigin: 'top', transform: 'rotateX(90deg)' }, 30)} />
      <div style={face({ left: 0, top: size, width: size, height, transformOrigin: 'top', transform: 'rotateX(90deg)' }, 30)} />
      <div style={face({ left: 0, top: 0, width: height, height: size, transformOrigin: 'left', transform: 'rotateY(-90deg)' }, 18)} />
      <div style={face({ left: size, top: 0, width: height, height: size, transformOrigin: 'left', transform: 'rotateY(-90deg)' }, 18)} />
    </div>
  )
}
