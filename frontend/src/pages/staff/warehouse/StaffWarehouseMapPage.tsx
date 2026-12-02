import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../../components/common/Icon'
import { StaffDashboardHeader, StaffStat } from '../../../components/staff/common/StaffDashboardUi'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { WarehouseMap2D } from '../../../components/staff/warehouse/WarehouseMap2D'
import { WarehouseMap3D } from '../../../components/staff/warehouse/WarehouseMap3D'
import { FLOOR_TONE, canHold, idealLevel, itemTone, kg, levelBands, loadRatio, placeHint, shelfMax, slotLabel } from '../../../components/staff/warehouse/warehouseMapUi'
import { getErrorMessage } from '../../../services/apiError'
import { warehouseService } from '../../../services/warehouseService'
import { useAuth } from '../../../state/authStore'
import type { WarehouseMap, WarehouseMapItem, WarehouseSlot } from '../../../types/warehouse'
import { formatViDateTime } from '../../../utils/format'
import { hasPermission } from '../../../utils/permissions'

type View = '3d' | '2d'
const VIEW_KEY = 'luna.warehouseMap.view'

function readView(): View {
  try {
    return window.localStorage.getItem(VIEW_KEY) === '2d' ? '2d' : '3d'
  } catch {
    return '3d'
  }
}

/**
 * Sơ đồ kho của nhóm OPERATIONS: dãy > kệ > tầng > ô. Quy tắc xếp: đồ nặng để dưới, đồ nhẹ để trên — mỗi tầng có sức chịu
 * tải riêng, hệ thống gợi ý ô vừa nhất và chặn xếp kiện quá tải. Xem dạng 3D (kéo để xoay) hoặc 2D (mặt đứng từng kệ).
 */
export function StaffWarehouseMapPage() {
  const { user } = useAuth()
  const canAssign = hasPermission(user, 'INBOUND.RECEIVE')
  const [warehouseId, setWarehouseId] = useState<number | undefined>(undefined)
  const [data, setData] = useState<WarehouseMap | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<View>(readView)
  const [selected, setSelected] = useState<string | null>(null)
  /** Kiện đang chờ chọn ô (từ danh sách chưa xếp, hoặc "Chuyển ô") */
  const [picking, setPicking] = useState<WarehouseMapItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    warehouseService.getWarehouseMap(warehouseId)
      .then((m) => { if (alive) { setData(m); setError(null) } })
      .catch((c) => { if (alive) setError(getErrorMessage(c)) })
    return () => { alive = false }
  }, [warehouseId, tick])

  useEffect(() => {
    try { window.localStorage.setItem(VIEW_KEY, view) } catch { /* trình duyệt chặn lưu: bỏ qua */ }
  }, [view])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(id)
  }, [notice])

  const slot = useMemo(() => data?.slots.find((s) => s.slot_code === selected) ?? null, [data, selected])
  const suggestedForPick = picking
    ? picking.suggested_slot ?? data?.slots
      .filter((s) => canHold(s, picking) && !s.items.some((it) => it.inbound_id === picking.inbound_id))
      .sort((a, b) => a.max_weight_kg - b.max_weight_kg || b.items.length - a.items.length || a.zone.localeCompare(b.zone) || a.rack - b.rack || a.position - b.position)[0]?.slot_code ?? null
    : null

  async function assign(item: WarehouseMapItem, code: string) {
    setSaving(true)
    try {
      const next = await warehouseService.assignWarehouseSlot(item.inbound_id, code)
      setData(next)
      setPicking(null)
      setSelected(code)
      setNotice({ text: `Đã xếp "${item.product_name}" vào ô ${code}.` })
    } catch (c) {
      setNotice({ text: getErrorMessage(c), error: true })
      setTick((t) => t + 1)
    } finally {
      setSaving(false)
    }
  }

  function onSelect(s: WarehouseSlot) {
    if (picking && canAssign && canHold(s, picking) && !s.items.some((it) => it.inbound_id === picking.inbound_id)) {
      void assign(picking, s.slot_code)
      return
    }
    setSelected((cur) => (cur === s.slot_code ? null : s.slot_code))
  }

  if (error && !data) {
    return (
      <div className="flex flex-col gap-6">
        <StaffDashboardHeader title="Sơ đồ kho" />
        <p role="alert" className="rounded-xl border border-luna-danger/40 bg-luna-danger-fill/40 p-4 text-sm text-luna-danger">{error}</p>
      </div>
    )
  }

  const stats = data?.stats
  const bands = data ? levelBands(data.levels) : []

  return (
    <div className="flex flex-col gap-6">
      <StaffDashboardHeader
        title="Sơ đồ kho"
        text="Đồ nặng để dưới, đồ nhẹ để trên. Mỗi tầng kệ có sức chịu tải riêng: hệ thống gợi ý ô vừa nhất với cân nặng của kiện và không cho xếp kiện nặng hơn sức chịu tải của ô."
        meta={data && <span>{data.warehouse.name}</span>}
        aside={
          <>
            {data && data.warehouses.length > 1 && (
              <label className="flex items-center gap-2 text-sm text-luna-body">
                <span className="sr-only">Chọn kho</span>
                <select
                  value={data.warehouse.warehouse_id}
                  onChange={(e) => { setWarehouseId(Number(e.target.value)); setSelected(null); setPicking(null) }}
                  className="h-10 rounded-lg border border-luna-line bg-luna-card px-3 text-sm text-luna-text"
                >
                  {data.warehouses.map((w) => <option key={w.warehouse_id} value={w.warehouse_id}>{w.name}</option>)}
                </select>
              </label>
            )}
            <button
              type="button"
              onClick={() => setTick((t) => t + 1)}
              aria-label="Tải lại sơ đồ"
              className="grid size-10 place-items-center rounded-lg border border-luna-line text-luna-body transition hover:border-luna-primary/50 hover:text-luna-primary"
            >
              <Icon name="refresh" className="text-lg!" />
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StaffStat label="Ô đang dùng" icon="inventory_2" value={stats ? stats.used : '—'} unit={stats && `/ ${stats.total} ô`} />
        <StaffStat label="Ô trống" icon="check_box_outline_blank" value={stats ? stats.free : '—'} />
        <StaffStat label="Kiện chưa xếp ô" icon="move_to_inbox" value={stats ? stats.unplaced : '—'} tone={stats && stats.unplaced > 0 ? 'warn' : 'plain'} />
        <StaffStat label="Ô quá tải" icon="warning" value={stats ? stats.overweight : '—'} tone={stats && stats.overweight > 0 ? 'alert' : 'plain'} />
      </div>

      {notice && (
        <p role={notice.error ? 'alert' : 'status'} className={`rounded-xl border p-3.5 text-sm ${notice.error ? 'border-luna-danger/40 bg-luna-danger-fill/40 text-luna-danger' : 'border-luna-success/30 bg-luna-success/10 text-luna-success'}`}>
          {notice.text}
        </p>
      )}

      {picking && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-primary/40 bg-luna-primary/[0.07] p-3.5 text-sm">
          <p className="text-luna-body">
            Chọn ô cho <b className="text-luna-text">{picking.product_name}</b> ({kg(picking.weight_kg)}). Ô sáng là ô đủ sức chịu tải; ô viền nét đứt
            {suggestedForPick && <> là ô gợi ý <b className="text-luna-primary">{suggestedForPick}</b></>}.
          </p>
          <div className="flex gap-2">
            {suggestedForPick && (
              <button
                type="button"
                disabled={saving}
                onClick={() => assign(picking, suggestedForPick)}
                className="inline-flex min-h-10 items-center rounded-lg bg-luna-primary px-4 font-bold text-luna-on-primary transition hover:bg-luna-primary-hover disabled:opacity-50"
              >
                {saving ? 'Đang xếp…' : `Xếp vào ${suggestedForPick}`}
              </button>
            )}
            <button type="button" onClick={() => setPicking(null)} className="inline-flex min-h-10 items-center rounded-lg border border-luna-line px-4 font-semibold text-luna-body transition hover:text-luna-text">
              Huỷ
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Sơ đồ" className="flex min-w-0 flex-col gap-4 rounded-luna border border-luna-line bg-luna-card/60 p-4 sm:p-5">
          {/* Nút đổi kiểu xem nằm ngay trong khung sơ đồ, không phải cuộn lên đầu trang */}
          <div className="flex flex-wrap items-start justify-between gap-3">
          <ul aria-label="Sức chịu tải theo tầng" className="flex flex-1 flex-wrap gap-x-5 gap-y-2 text-xs text-luna-body">
            {bands.map((b) => (
              <li key={b.level} className="flex items-center gap-2">
                <span aria-hidden className="size-3 rounded-sm" style={{ background: b.tone }} />
                Tầng {b.level}: {b.band}
              </li>
            ))}
            {data && (
              <li className="flex items-center gap-2">
                <span aria-hidden className="size-3 rounded-sm" style={{ background: FLOOR_TONE }} />
                Khu sàn / pallet: trên {kg(shelfMax(data.levels))}, tối đa {data.floor.max_items} kiện · {kg(data.floor.max_weight_kg)} mỗi pallet
              </li>
            )}
            <li className="flex items-center gap-2">
              <span aria-hidden className="size-3 rounded-sm bg-luna-danger" />
              Quá tải
            </li>
          </ul>
        <div role="radiogroup" aria-label="Kiểu xem" className="flex rounded-lg border border-luna-line bg-luna-card p-1">
          {(['3d', '2d'] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={view === v}
              onClick={() => setView(v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-semibold transition ${
                view === v ? 'bg-luna-primary text-luna-on-primary' : 'text-luna-body hover:text-luna-text'
              }`}
            >
              <Icon name={v === '3d' ? 'view_in_ar' : 'grid_view'} className="text-base!" />
              {v === '3d' ? '3D' : '2D'}
            </button>
          ))}
        </div>
          </div>
          {!data ? (
            <div className="h-[22rem] animate-pulse rounded-xl bg-luna-bg/60 sm:h-[30rem]" aria-label="Đang tải sơ đồ" />
          ) : view === '3d' ? (
            <WarehouseMap3D map={data} selected={selected} suggested={suggestedForPick} picking={picking} onSelect={onSelect} />
          ) : (
            <WarehouseMap2D map={data} selected={selected} suggested={suggestedForPick} picking={picking} onSelect={onSelect} />
          )}
        </section>

        <aside className="flex flex-col gap-6">
          {slot && data && (
            <SlotDetail
              map={data}
              slot={slot}
              canAssign={canAssign}
              onMove={(item) => setPicking(item)}
              onClose={() => setSelected(null)}
            />
          )}
          <section aria-labelledby="unplaced-title" className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-card/60 p-4">
            <h2 id="unplaced-title" className="flex items-center justify-between text-base font-semibold text-luna-text">
              Kiện chưa xếp ô
              <span className="luna-num text-sm font-normal text-luna-muted">{data?.unplaced.length ?? 0}</span>
            </h2>
            {data && data.unplaced.length === 0 && <p className="text-sm text-luna-muted">Mọi kiện trong kho đã có ô.</p>}
            <ul className="flex flex-col gap-2">
              {data?.unplaced.map((u) => (
                <li key={u.inbound_id} className={`flex flex-col gap-2.5 rounded-xl border p-3 ${picking?.inbound_id === u.inbound_id ? 'border-luna-primary/60 bg-luna-primary/[0.07]' : 'border-luna-line bg-luna-bg/50'}`}>
                  <div className="flex items-center gap-3">
                    {u.image_url
                      ? <Photo url={u.image_url} alt={u.product_name} className="size-11 shrink-0 rounded-lg object-cover" />
                      : <span aria-hidden className="size-11 shrink-0 rounded-lg bg-luna-elevated" />}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-luna-text" title={u.product_name}>{u.product_name}</p>
                      <p className="text-xs text-luna-muted">
                        {u.inbound_id} · <span className="luna-num">{kg(u.weight_kg)}</span> · {placeHint(data, u.weight_kg)}
                      </p>
                    </div>
                  </div>
                  {!u.suggested_slot && (
                    <NoRoom
                      map={data}
                      item={u}
                      onOpen={(id) => { setWarehouseId(id); setSelected(null); setPicking(null) }}
                    />
                  )}
                  {canAssign && !(u.weight_kg != null && u.weight_kg > data.floor.max_weight_kg) && (
                    <div className="flex gap-2">
                      {u.suggested_slot ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => assign(u, u.suggested_slot!)}
                          className="inline-flex min-h-9 flex-1 items-center justify-center rounded-lg bg-luna-primary px-3 text-sm font-bold text-luna-on-primary transition hover:bg-luna-primary-hover disabled:opacity-50"
                        >
                          Xếp vào {u.suggested_slot}
                        </button>
                      ) : (
                        <span className="flex-1" />
                      )}
                      <button
                        type="button"
                        onClick={() => setPicking(picking?.inbound_id === u.inbound_id ? null : u)}
                        className="inline-flex min-h-9 items-center rounded-lg border border-luna-line px-3 text-sm font-semibold text-luna-body transition hover:border-luna-primary/50 hover:text-luna-primary"
                      >
                        Chọn ô khác
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}

function SlotDetail({ map, slot, canAssign, onMove, onClose }: {
  map: WarehouseMap
  slot: WarehouseSlot
  canAssign: boolean
  onMove: (item: WarehouseMapItem) => void
  onClose: () => void
}) {
  const floor = slot.kind === 'FLOOR'
  const ratio = Math.min(1, loadRatio(slot))
  return (
    <section aria-labelledby="slot-title" className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-card/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="slot-title" className="luna-num text-lg font-semibold text-luna-text">{slot.slot_code}</h2>
          <p className="text-xs text-luna-muted">{slotLabel(slot)} · chịu tải tối đa {kg(slot.max_weight_kg)}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng chi tiết ô" className="grid size-8 place-items-center rounded-lg text-luna-muted transition hover:text-luna-text">
          <Icon name="close" className="text-lg!" />
        </button>
      </div>
      {floor && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-luna-body">
            Đang chất <b className="luna-num text-luna-text">{slot.items.length}/{slot.max_items}</b> kiện ·{' '}
            <b className={`luna-num ${slot.overloaded ? 'text-luna-danger' : 'text-luna-text'}`}>{kg(slot.load_kg)}</b> / {kg(slot.max_weight_kg)}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-luna-bg" aria-hidden>
            <div className={`h-full origin-left rounded-full ${slot.overloaded ? 'bg-luna-danger' : 'bg-luna-primary'}`} style={{ transform: `scaleX(${ratio})` }} />
          </div>
        </div>
      )}
      {slot.overloaded && (
        <p role="alert" className="rounded-lg border border-luna-danger/40 bg-luna-danger-fill/40 p-2.5 text-xs text-luna-danger">
          {floor
            ? 'Tổng cân nặng trên pallet vượt sức chịu tải. Chuyển bớt kiện sang pallet khác.'
            : (slot.item?.weight_kg ?? 0) > shelfMax(map.levels)
              ? 'Kiện nặng hơn sức chịu tải của ô. Chuyển xuống khu sàn / pallet.'
              : 'Kiện nặng hơn sức chịu tải của ô. Chuyển xuống tầng thấp hơn.'}
        </p>
      )}
      {slot.items.length === 0 ? (
        <p className="text-sm text-luna-body">Ô trống.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {slot.items.map((item) => (
            <li key={item.inbound_id} className={`flex flex-col gap-3 ${floor ? 'rounded-xl border border-luna-line bg-luna-bg/50 p-3' : ''}`}>
              <ItemDetail map={map} slot={slot} item={item} canAssign={canAssign} onMove={onMove} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ItemDetail({ map, slot, item, canAssign, onMove }: {
  map: WarehouseMap
  slot: WarehouseSlot
  item: WarehouseMapItem
  canAssign: boolean
  onMove: (item: WarehouseMapItem) => void
}) {
  const heavy = item.weight_kg != null && item.weight_kg > shelfMax(map.levels)
  // Kiện đủ nhẹ để lên tầng cao hơn / lên kệ: chừa tầng thấp và khu sàn cho đồ nặng
  const better = !slot.overloaded && slot.kind === 'SHELF' ? idealLevel(map.levels, item.weight_kg) : null
  const offFloor = !slot.overloaded && slot.kind === 'FLOOR' && !heavy
  return (
    <>
      <div className="flex items-center gap-3">
        {item.image_url
          ? <Photo url={item.image_url} alt={item.product_name} className="size-12 shrink-0 rounded-lg object-cover" />
          : <span aria-hidden className="size-12 shrink-0 rounded-lg" style={{ background: itemTone(map.levels, item) }} />}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-luna-text">{item.product_name}</p>
          <p className="text-xs text-luna-muted">{item.inbound_id} · {item.consignment_id}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-luna-muted">Cân nặng</dt>
        <dd className="luna-num text-right text-luna-text">{kg(item.weight_kg)}</dd>
        {item.received_at && (<><dt className="text-luna-muted">Nhận kho</dt><dd className="text-right text-luna-text">{formatViDateTime(item.received_at)}</dd></>)}
        {item.assigned_at && (<><dt className="text-luna-muted">Xếp vào ô</dt><dd className="text-right text-luna-text">{formatViDateTime(item.assigned_at)}</dd></>)}
      </dl>
      {better != null && better > slot.level && (
        <p className="rounded-lg border border-luna-line bg-luna-bg/50 p-2.5 text-xs text-luna-body">
          Kiện nhẹ đang chiếm tầng chịu tải lớn. Nên chuyển lên tầng {better} để chừa chỗ cho đồ nặng.
        </p>
      )}
      {offFloor && (
        <p className="rounded-lg border border-luna-line bg-luna-bg/50 p-2.5 text-xs text-luna-body">
          Kiện không quá tải đang nằm ở khu sàn. Nên đưa lên kệ (tầng {idealLevel(map.levels, item.weight_kg)}) để chừa pallet cho hàng nặng.
        </p>
      )}
      {canAssign && (
        <button
          type="button"
          onClick={() => onMove(item)}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-luna-primary/40 text-sm font-semibold text-luna-primary transition hover:bg-luna-primary/10"
        >
          <Icon name="open_with" className="text-lg!" /> Chuyển sang ô khác
        </button>
      )}
    </>
  )
}

/** Kiện không có ô vừa trong kho này: quá khổ, hoặc kho đã hết chỗ thì báo các kho khác còn ô đủ sức chịu tải */
function NoRoom({ map, item, onOpen }: { map: WarehouseMap; item: WarehouseMapItem; onOpen: (warehouseId: number) => void }) {
  const others = item.other_warehouses ?? []
  if (item.weight_kg != null && item.weight_kg > map.floor.max_weight_kg) {
    return (
      <p role="alert" className="rounded-lg border border-luna-danger/40 bg-luna-danger-fill/40 p-2.5 text-xs text-luna-danger">
        Quá khổ: nặng hơn sức chịu tải của ô pallet ({kg(map.floor.max_weight_kg)}). Cần kê riêng và báo quản lý kho xử lý.
      </p>
    )
  }
  if (others.length === 0) {
    return (
      <p role="alert" className="rounded-lg border border-luna-danger/40 bg-luna-danger-fill/40 p-2.5 text-xs text-luna-danger">
        Không kho nào còn ô trống đủ sức chịu tải cho kiện này.
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-luna-warning/40 bg-luna-warning/10 p-2.5 text-xs">
      <p className="text-luna-warning">Kho này đã hết ô đủ sức chịu tải. Kho còn chỗ để điều phối:</p>
      <ul className="flex flex-col gap-1">
        {others.map((w) => (
          <li key={w.warehouse_id} className="flex items-center justify-between gap-2 text-luna-body">
            <span className="min-w-0 truncate">{w.name} · <span className="luna-num">{w.free_slots}</span> ô vừa</span>
            <button
              type="button"
              onClick={() => onOpen(w.warehouse_id)}
              className="shrink-0 font-semibold text-luna-primary underline-offset-2 hover:underline"
            >
              Xem sơ đồ
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
