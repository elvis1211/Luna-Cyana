import { useId } from 'react'
import type { CriterionKey, InventoryType } from '../../../types/reviewTask'
import { INVENTORY_LABEL, criteriaFor } from '../../../utils/reviewCriteria'
import { Icon } from '../../common/Icon'
import { chipCyan, reviewCard, reviewCardTitle } from './reviewStyles'

/**
 * Checklist kiểm duyệt theo loại kho (§7.2). Tiêu chí bị khoá (bản sửa không đổi trường liên quan)
 * được giữ kết quả lần trước và không cần đánh dấu lại (§7.3).
 * `disabledReason`: khi chưa nhận task hoặc không còn quyền xử lý.
 */
export function ReviewChecklist({
  inventory,
  checked,
  locked,
  onToggle,
  disabledReason,
}: {
  inventory: InventoryType
  checked: Partial<Record<CriterionKey, boolean>>
  locked: CriterionKey[]
  onToggle: (key: CriterionKey, value: boolean) => void
  disabledReason: string | null
}) {
  const baseId = useId()
  const criteria = criteriaFor(inventory)
  const required = criteria.filter((c) => !locked.includes(c.key))
  const disabled = disabledReason !== null

  return (
    <section aria-labelledby={`${baseId}-title`} className={reviewCard}>
      <div className="flex items-start justify-between gap-3 border-b border-white/5 pb-4">
        <h2 id={`${baseId}-title`} className={reviewCardTitle}>
          Checklist kiểm duyệt · {INVENTORY_LABEL[inventory]}
        </h2>
        <span className={chipCyan}>{required.length} mục cần đánh giá</span>
      </div>

      {disabled && <p className="mt-4 rounded-lg border border-white/5 bg-luna-bg/70 p-3 text-xs leading-5 text-luna-muted">{disabledReason}</p>}

      <ul className="mt-4 flex flex-col gap-3">
        {criteria.map((criterion, index) => {
          const id = `${baseId}-${criterion.key}`
          const isLocked = locked.includes(criterion.key)
          const on = isLocked || (checked[criterion.key] ?? false)
          return (
            <li key={criterion.key}>
              <label
                htmlFor={id}
                className={`flex gap-3 rounded-lg border p-3.5 transition ${
                  isLocked
                    ? 'cursor-default border-white/5 bg-luna-bg/60'
                    : on
                      ? 'cursor-pointer border-luna-primary/60 bg-luna-primary/[0.07] shadow-[0_0_14px_rgb(116_220_229/0.12)]'
                      : disabled
                        ? 'cursor-not-allowed border-white/5 bg-luna-card opacity-70'
                        : 'cursor-pointer border-white/5 bg-luna-card hover:border-luna-primary/30'
                }`}
              >
                <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
                  {isLocked ? (
                    <Icon name="lock" className="text-base! text-luna-muted" />
                  ) : (
                    <>
                      <input
                        id={id}
                        type="checkbox"
                        checked={on}
                        disabled={disabled}
                        onChange={(e) => onToggle(criterion.key, e.target.checked)}
                        className="peer absolute inset-0 cursor-pointer appearance-none rounded-[5px] border border-luna-line bg-luna-bg checked:border-luna-primary checked:bg-luna-primary disabled:cursor-not-allowed"
                      />
                      <Icon name="check" className="pointer-events-none relative text-base! font-bold text-luna-on-primary opacity-0 peer-checked:opacity-100" />
                    </>
                  )}
                </span>
                <span className="min-w-0">
                  <span className={`block text-sm font-bold ${isLocked ? 'text-luna-muted' : on ? 'text-luna-primary' : 'text-luna-text'}`}>
                    {index + 1}. {criterion.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-luna-muted">
                    {isLocked ? 'Đạt ở bản đang áp dụng và không bị thay đổi — giữ kết quả, không đánh giá lại.' : criterion.description}
                  </span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      <p className="mt-4 text-xs leading-5 text-luna-muted">
        Cần đánh dấu đủ {required.length} mục để phê duyệt. Giá bán không thuộc tiêu chí kiểm duyệt.
      </p>
    </section>
  )
}
