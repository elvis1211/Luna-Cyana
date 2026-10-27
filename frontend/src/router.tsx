import { PaymentPage } from './pages/PaymentPage'
import { BuyerWalletPage } from './pages/BuyerWalletPage'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { GuestOnly } from './components/layout/GuestOnly'
import { CartPage } from './pages/CartPage'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RegisterPage } from './pages/RegisterPage'
import { VerifyOtpPage } from './pages/VerifyOtpPage'
import { SellerDashboardPage } from './pages/SellerDashboardPage'
import { MyInventoryPage } from './pages/MyInventoryPage'
import { AddInventoryItemPage } from './pages/AddInventoryItemPage'
import { InventoryItemDetailPage } from './pages/InventoryItemDetailPage'
import { RoleGuard, RoleHomeRoute } from './components/layout/RoleHomeRoutes'
import { BidHistoryPage } from './pages/BidHistoryPage'
import { MyAuctionsPage } from './pages/MyAuctionsPage'
import { SellerAuctionDetailPage } from './pages/SellerAuctionDetailPage'
import { SellerAuctionEditorPage } from './pages/SellerAuctionEditorPage'
import { BuyerProfilePage } from './pages/BuyerProfilePage'
import { LiveAuctionsPage } from './pages/LiveAuctionsPage'
import { AuctionLotPage } from './pages/AuctionLotPage'

export const router = createBrowserRouter([
  { path: '/', element: <RoleHomeRoute /> },
  {
    path: '/buyer/home',
    element: <RoleGuard role="BUYER"><HomePage /></RoleGuard>,
  },
  {
    path: '/buyer/auctions',
    element: <RoleGuard role="BUYER"><LiveAuctionsPage /></RoleGuard>,
  },{
    path: '/buyer/history',
    element: <RoleGuard role="BUYER"><BidHistoryPage /></RoleGuard>,
  },
  {
    path: '/buyer/profile',
    element: <BuyerProfilePage />,
  },
  {
    path: '/buyer/profile/update',
    element: <BuyerProfilePage />,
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
  { path: '/cart', element: <Navigate to="/buyer/cart" replace /> },
  { path: '/buyer/products', element: <ComingSoonPage /> },
  { path: '/buyer/payment', element: <RoleGuard role="BUYER"><PaymentPage /></RoleGuard> },
  { path: '/buyer/cart', element: <RoleGuard role="BUYER"><CartPage /></RoleGuard> },
  { path: '/buyer/wallet', element: <RoleGuard role="BUYER"><BuyerWalletPage /></RoleGuard> },
  { path: '/auction/:auctionId', element: <RoleGuard role="BUYER"><AuctionLotPage /></RoleGuard> },
  {
    path: '/seller/dashboard',
    element: <RoleGuard role="SELLER"><SellerDashboardPage /></RoleGuard>,
  },
  {
    path: '/seller/inventory',
    element: <RoleGuard role="SELLER"><MyInventoryPage /></RoleGuard>,
  },
  {
    path: '/seller/inventory/new',
    element: <RoleGuard role="SELLER"><AddInventoryItemPage /></RoleGuard>,
  },
  {
    path: '/seller/inventory/:productId',
    element: <RoleGuard role="SELLER"><InventoryItemDetailPage /></RoleGuard>,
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
