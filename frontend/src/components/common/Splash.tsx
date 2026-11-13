import { LunaMark } from '../guest/LunaUi'

/** Màn chờ khi đang kiểm tra phiên đăng nhập */
export function Splash() {
  return (
    <div className="grid min-h-screen place-items-center" role="status" aria-label="Đang tải">
      <span className="animate-pulse">
        <LunaMark size="lg" />
      </span>
    </div>
  )
}
