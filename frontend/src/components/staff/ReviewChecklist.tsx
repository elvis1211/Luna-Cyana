import { useId, useState } from 'react'

const ITEMS = [
  'Photos look genuine',
  'Description is accurate',
  'Price is sensible',
  'Not a prohibited item',
  'Schedule is valid',
]

/** Gợi ý khi xem xét: chỉ nằm trên màn hình, không lưu và không ảnh hưởng nút Approve/Reject. */
export function ReviewChecklist() {
  const baseId = useId()
  const [checked, setChecked] = useState<boolean[]>(() => ITEMS.map(() => false))

  return (
    <fieldset className="border-t border-white/10 pt-5">
      <legend className="text-xs font-semibold uppercase tracking-widest text-stone-500">Review checklist</legend>
      <p className="mt-2 text-xs text-stone-500">A reading aid only. It is not saved and does not limit your decision.</p>
      <ul className="mt-3 flex flex-col gap-1">
        {ITEMS.map((label, index) => {
          const id = `${baseId}-${index}`
          return (
            <li key={label}>
              <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-stone-300">
                <input
                  id={id}
                  type="checkbox"
                  checked={checked[index]}
                  onChange={(e) => setChecked((prev) => prev.map((v, i) => (i === index ? e.target.checked : v)))}
                  className="size-5 shrink-0 accent-amber-300"
                />
                {label}
              </label>
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}
