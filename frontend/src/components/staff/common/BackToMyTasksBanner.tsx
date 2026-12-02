import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { BACK_DELAY_MS, BACK_TO_MY_TASKS } from './backToMyTasks'
import type { BackToMyTasksDetail } from './backToMyTasks'

/**
 * Thông báo nổi trong console Staff: "Đã … · Chuyển về hàng đợi task của bạn sau 2 giây" kèm nút ở lại.
 * Hết giờ thì chuyển trang; Staff tự rời trang trước thì huỷ.
 */
export function BackToMyTasksBanner() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [pending, setPending] = useState<BackToMyTasksDetail | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const startedAt = useRef<string>('')

  useEffect(() => {
    const onDone = (e: Event) => {
      const detail = (e as CustomEvent<BackToMyTasksDetail>).detail
      window.clearTimeout(timer.current)
      startedAt.current = window.location.pathname
      setPending(detail)
      timer.current = window.setTimeout(() => {
        setPending(null)
        navigate(detail.path)
      }, BACK_DELAY_MS)
    }
    window.addEventListener(BACK_TO_MY_TASKS, onDone)
    return () => {
      window.removeEventListener(BACK_TO_MY_TASKS, onDone)
      window.clearTimeout(timer.current)
    }
  }, [navigate])

  // Staff tự chuyển sang trang khác trong lúc chờ: không kéo về nữa
  useEffect(() => {
    if (pending && pathname !== startedAt.current) {
      window.clearTimeout(timer.current)
      setPending(null)
    }
  }, [pathname, pending])

  if (!pending) return null
  const stay = () => {
    window.clearTimeout(timer.current)
    setPending(null)
  }
  return (
    <div role="status" className="fixed bottom-6 left-1/2 z-50 flex w-[min(92vw,560px)] -translate-x-1/2 items-center gap-3 rounded-xl border border-luna-primary/40 bg-luna-surface/95 px-4 py-3 shadow-2xl backdrop-blur transition-[opacity,translate] duration-400 ease-[ease] starting:opacity-0 motion-safe:starting:translate-y-full">
      <Icon name="task_alt" className="text-2xl text-luna-success" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-luna-text">{pending.message}</p>
        <p className="text-xs text-luna-body">Chuyển về hàng đợi task của bạn sau {BACK_DELAY_MS / 1000} giây…</p>
      </div>
      <button type="button" onClick={stay} className="shrink-0 rounded-lg border border-luna-line px-3 py-1.5 text-xs font-semibold text-luna-body hover:text-luna-text">
        Ở lại trang
      </button>
    </div>
  )
}
