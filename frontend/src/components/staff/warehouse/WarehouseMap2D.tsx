import type { WarehouseMap, WarehouseMapItem, WarehouseSlot } from '../../../types/warehouse'
import { itemInk, itemTone, kg, pickState, shelfMax, slotLabel } from './warehouseMapUi'

/**
 * Sơ đồ kho dạng mặt đứng: mỗi dãy là một hàng kệ, mỗi kệ vẽ từ tầng cao nhất (trên) xuống tầng 1 (sát sàn).
 * Đây là bản thao tác được bằng bàn phím của sơ đồ 3D.
 */
export function WarehouseMap2D({ map, selected, suggested, picking, onSelect }: {
  map: WarehouseMap
  selected: string | null
  /** Ô gợi ý cho kiện đang chọn */
  suggested: string | null
  /** Kiện đang chờ chọn ô để xếp */
  picking: WarehouseMapItem | null
  onSelect: (slot: WarehouseSlot) => void
}) {
  const shelf = map.slots.filter((s) => s.kind !== 'FLOOR')
  const floor = map.slots.filter((s) => s.kind === 'FLOOR').sort((a, b) => a.position - b.position)
  const zones = [...new Set(shelf.map((s) => s.zone))]
  const levels = [...map.levels].sort((a, b) => b.level - a.level)

  return (
    <div className="flex flex-col gap-6">
      {zones.map((zone) => {
        const racks = [...new Set(shelf.filter((s) => s.zone === zone).map((s) => s.rack))].sort((a, b) => a - b)
        return (
          <section key={zone} aria-label={`Dãy ${zone}`} className="flex flex-col gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-luna-muted">Dãy {zone}</h3>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {racks.map((rack) => (
                <div key={rack} className="rounded-xl border border-luna-line bg-luna-bg/50 p-3">
                  <p className="mb-2 text-sm font-semibold text-luna-text">Kệ {String(rack).padStart(2, '0')}</p>
                  <div className="flex flex-col gap-1.5">
                    {levels.map((l) => {
                      const cells = shelf
                        .filter((s) => s.zone === zone && s.rack === rack && s.level === l.level)
                        .sort((a, b) => a.position - b.position)
                      return (
                        <div key={l.level} className="flex items-center gap-1.5">
                          <span className="luna-num w-6 shrink-0 text-[0.6875rem] font-semibold text-luna-muted" title={`Tầng ${l.level}: tối đa ${kg(l.max_weight_kg)} mỗi ô`}>
                            T{l.level}
                          </span>
                          <div className="grid flex-1 grid-cols-3 gap-1.5 border-b-2 border-luna-line pb-1.5">
                            {cells.map((s) => (
                              <Cell
                                key={s.slot_code}
                                map={map}
                                slot={s}
                                selected={selected === s.slot_code}
                                suggested={suggested === s.slot_code}
                                picking={picking}
                                onSelect={onSelect}
                              />
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )
      })}
      {floor.length > 0 && (
        <section aria-label="Khu sàn / pallet" className="flex flex-col gap-3">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-luna-muted">
            Khu sàn / pallet <span className="normal-case tracking-normal">· hàng nặng hơn {kg(shelfMax(map.levels))}, tối đa {kg(map.floor.max_weight_kg)} mỗi pallet</span>
          </h3>
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-luna-line bg-luna-bg/50 p-3 sm:grid-cols-6">
            {floor.map((s) => (
              <Cell
                key={s.slot_code}
                map={map}
                slot={s}
                selected={selected === s.slot_code}
                suggested={suggested === s.slot_code}
                picking={picking}
                onSelect={onSelect}
                tall
              />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function Cell({ map, slot, selected, suggested, picking, onSelect, tall = false }: {
  map: WarehouseMap
  slot: WarehouseSlot
  selected: boolean
  suggested: boolean
  picking: WarehouseMapItem | null
  onSelect: (slot: WarehouseSlot) => void
  /** Ô pallet khu sàn: cao hơn, ghi mã ô */
  tall?: boolean
}) {
  const pick = pickState(slot, picking)
  const item = slot.item
  const status = slot.items.length === 0
    ? 'trống'
    : tall
      ? `${slot.items.length}/${slot.max_items} kiện, ${kg(slot.load_kg)}: ${slot.items.map((it) => it.product_name).join(', ')}${slot.overloaded ? ', quá tải' : ''}`
      : `${item!.product_name}, ${kg(item!.weight_kg)}${slot.overloaded ? ', quá tải' : ''}`
  const ring = selected
    ? 'ring-2 ring-luna-text ring-offset-2 ring-offset-luna-bg'
    : suggested
      ? 'ring-2 ring-luna-primary ring-offset-2 ring-offset-luna-bg'
      : ''
  return (
    <button
      type="button"
      onClick={() => onSelect(slot)}
      disabled={pick === 'blocked'}
      aria-pressed={selected}
      aria-label={`${slotLabel(slot)}, chịu tải ${kg(slot.max_weight_kg)}: ${status}${suggested ? ', ô gợi ý' : ''}`}
      title={`${slot.slot_code} · tối đa ${kg(slot.max_weight_kg)}${slot.items.map((it) => ` · ${it.product_name} (${kg(it.weight_kg)})`).join('')}`}
      className={`relative flex ${tall ? 'h-14' : 'h-9'} min-w-0 items-center justify-center rounded-md text-[0.6875rem] font-semibold transition-[opacity,box-shadow] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-primary ${ring} ${
        pick === 'blocked' ? 'cursor-not-allowed opacity-25' : ''
      } ${
        item
          ? itemInk(map.levels, item)
          : pick === 'target'
            ? 'border border-dashed border-luna-primary bg-luna-primary/10 text-luna-primary hover:bg-luna-primary/20'
            : 'border border-luna-line/80 bg-luna-card/60 text-luna-muted hover:border-luna-primary/50'
      }`}
      style={item ? { background: itemTone(map.levels, item) } : undefined}
    >
      {item && tall ? (
        <span className="flex min-w-0 flex-col items-center leading-tight">
          <span className="luna-num truncate px-1">{kg(slot.load_kg)}</span>
          <span className="luna-num text-[0.625rem] font-medium opacity-80">{slot.slot_code} · {slot.items.length}/{slot.max_items}</span>
        </span>
      ) : item ? (
        <span className="luna-num truncate px-1">{kg(item.weight_kg).replace(' kg', '')}</span>
      ) : (
        <span aria-hidden>{tall ? slot.slot_code : slot.position}</span>
      )}
    </button>
  )
}
