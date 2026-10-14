import { BRAND } from '../../utils/constants'

export function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-neutral-900">
      <span className="font-display text-xl uppercase tracking-widest text-amber-300">{BRAND}</span>
    </div>
  )
}
