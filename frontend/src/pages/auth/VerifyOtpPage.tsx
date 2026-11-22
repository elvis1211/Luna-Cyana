import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { OtpFlow } from '../../components/auth/OtpFlow'
import { ActivatedPanel } from '../../components/auth/ActivatedPanel'

/**
 * Xác thực email cho tài khoản chưa kích hoạt (thường đến từ màn đăng nhập báo "chưa xác thực").
 * Ở đây không có mật khẩu nên kích hoạt xong chuyển về trang đăng nhập, điền sẵn email.
 */
export function VerifyOtpPage() {
  const navigate = useNavigate()
  const state = useLocation().state as { email?: string; justSent?: boolean } | null
  const [email, setEmail] = useState(state?.email ?? '')
  const [done, setDone] = useState(false)

  if (done) {
    return (
      <ActivatedPanel
        redirectLabel="Đang chuyển tới trang đăng nhập…"
        onDone={() => navigate('/login', { replace: true, state: { email, notice: 'Đã kích hoạt tài khoản. Bạn có thể đăng nhập.' } })}
      />
    )
  }

  return (
    <OtpFlow
      email={email}
      onEmailChange={setEmail}
      justSent={state?.justSent}
      onVerified={() => setDone(true)}
      onBack={() => navigate('/login', { state: { email } })}
      backLabel="← Về đăng nhập"
    />
  )
}
