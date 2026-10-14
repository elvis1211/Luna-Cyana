import { createBrowserRouter } from 'react-router-dom'
import { GuestOnly } from './components/layout/GuestOnly'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RegisterPage } from './pages/RegisterPage'
import { VerifyOtpPage } from './pages/VerifyOtpPage'

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  {
    // Chỉ dành cho khách: đã đăng nhập thì tự chuyển đi
    element: <GuestOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/verify-otp', element: <VerifyOtpPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
    ],
  },
  { path: '/auction/:auctionId', element: <ComingSoonPage /> },
  { path: '*', element: <NotFoundPage /> },
])
