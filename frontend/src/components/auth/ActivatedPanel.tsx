import { AuthShell, RedirectProgress, SecureNote, SuccessMark } from './AuthShell'
import { useRedirectProgress } from './useRedirectProgress'

/** Khung H: tài khoản đã kích hoạt, thanh tiến trình rồi gọi `onDone` (đăng nhập luôn hoặc về trang đăng nhập). */
export function ActivatedPanel({
  name,
  role,
  redirectLabel,
  onDone,
}: {
  name?: string
  role?: 'BUYER' | 'SELLER'
  redirectLabel: string
  onDone: () => void
}) {
  const pct = useRedirectProgress(onDone)
  return (
    <AuthShell
      portal="customer"
      footer={
        <>
          <RedirectProgress label={redirectLabel} pct={pct} />
          <SecureNote>Thông tin của bạn được mã hóa và bảo mật.</SecureNote>
        </>
      }
    >
      <div className="mt-3 flex flex-col items-center text-center" role="status">
        <SuccessMark />
        <h2 className="text-[22px] font-semibold text-white">Tài khoản đã được kích hoạt</h2>
        {name && (
          <p className="mt-1 text-sm text-luna-muted">
            Xin chào, <span className="font-medium text-white">{name}</span>
          </p>
        )}
        {role && (
          <div className="mt-4 flex flex-col items-center gap-2">
            <span className="rounded-full bg-luna-primary px-4 py-1.5 text-xs font-semibold tracking-wider text-luna-on-primary shadow-sm">
              {role === 'SELLER' ? 'NGƯỜI BÁN' : 'NGƯỜI MUA'}
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium text-luna-muted">
              {role === 'SELLER' ? 'Bạn có thể đăng sản phẩm và ký gửi đấu giá ngay.' : 'Bạn có thể mua ngay và tham gia đấu giá.'}
            </span>
          </div>
        )}
      </div>
    </AuthShell>
  )
}
