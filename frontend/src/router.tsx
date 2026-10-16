import { createBrowserRouter } from 'react-router-dom'
import { GuestOnly } from './components/layout/GuestOnly'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RegisterPage } from './pages/RegisterPage'
import { VerifyOtpPage } from './pages/VerifyOtpPage'
import { SellerDashboardPage } from './pages/SellerDashboardPage'
import { RoleGuard, RoleHomeRoute } from './components/layout/RoleHomeRoutes'
import { BidHistoryPage } from './pages/BidHistoryPage'
import { MyAuctionsPage } from './pages/MyAuctionsPage'
import { SellerAuctionDetailPage } from './pages/SellerAuctionDetailPage'
import { SellerAuctionEditorPage } from './pages/SellerAuctionEditorPage'
import { BuyerProfilePage } from './pages/BuyerProfilePage'

export const router = createBrowserRouter([
  { path: '/', element: <RoleHomeRoute /> },
  {
    path: '/buyer/home',
    element: <RoleGuard role="BUYER"><HomePage /></RoleGuard>,
  },{
    path: '/buyer/history',
    element: <RoleGuard role="BUYER"><BidHistoryPage /></RoleGuard>,
  },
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
  {
    path: '/seller/dashboard',
    element: <RoleGuard role="SELLER"><SellerDashboardPage /></RoleGuard>,
  },
  {
    path: '/seller/auctions',
    element: <RoleGuard role="SELLER"><MyAuctionsPage /></RoleGuard>,
  },
  {
    path: '/seller/auction/:auctionId',
    element: <RoleGuard role="SELLER"><SellerAuctionDetailPage /></RoleGuard>,
  },
  {
    path: '/seller/auction/create',
    element: <RoleGuard role="SELLER"><SellerAuctionEditorPage /></RoleGuard>,
  },
  {
    path: '/seller/auction/:auctionId/edit',
    element: <RoleGuard role="SELLER"><SellerAuctionEditorPage /></RoleGuard>,
  },
  { path: '*', element: <NotFoundPage /> },
])
