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
import { BlockConsoleRoles, RoleGuard, RoleHomeRoute } from './components/layout/RoleHomeRoutes'
import { ConsoleLayout } from './components/layout/ConsoleLayout'
import { StaffHomePage } from './pages/StaffHomePage'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { AdminCreateStaffPage } from './pages/AdminCreateStaffPage'
import { StaffAuctionReviewPage } from './pages/StaffAuctionReviewPage'
import { StaffAuctionDetailPage } from './pages/StaffAuctionDetailPage'
import { STAFF_REVIEW_PATH } from './utils/staffPaths'
import { BidHistoryPage } from './pages/BidHistoryPage'
import { MyAuctionsPage } from './pages/MyAuctionsPage'
import { SellerAuctionDetailPage } from './pages/SellerAuctionDetailPage'
import { SellerAuctionEditorPage } from './pages/SellerAuctionEditorPage'
import { BuyerProfilePage } from './pages/BuyerProfilePage'
import { LiveAuctionsPage } from './pages/LiveAuctionsPage'
import { AuctionLotPage } from './pages/AuctionLotPage'
import { AboutPage } from './pages/guest/AboutPage'
import { GuidePage } from './pages/guest/GuidePage'
import { CategoriesPage } from './pages/guest/CategoriesPage'
import { CategoryDetailPage } from './pages/guest/CategoryDetailPage'
import { AuctionsPage } from './pages/guest/AuctionsPage'
import { GuestAuctionDetailPage } from './pages/guest/GuestAuctionDetailPage'
import { BuyNowPage } from './pages/guest/BuyNowPage'
import { GuestProductDetailPage } from './pages/guest/GuestProductDetailPage'

export const router = createBrowserRouter([
  { path: '/', element: <RoleHomeRoute /> },
  // Trang công khai Luna Cyana (header của guest home) — xem được khi chưa đăng nhập
  { path: '/gioi-thieu', element: <AboutPage /> },
  { path: '/huong-dan', element: <GuidePage audience="buyer" /> },
  { path: '/huong-dan/nguoi-ban', element: <GuidePage audience="seller" /> },
  { path: '/danh-muc', element: <CategoriesPage /> },
  { path: '/danh-muc/:categoryId', element: <CategoryDetailPage /> },
  { path: '/dau-gia', element: <AuctionsPage /> },
  { path: '/dau-gia/:auctionId', element: <GuestAuctionDetailPage /> },
  { path: '/mua-ngay', element: <BuyNowPage /> },
  { path: '/mua-ngay/:productId', element: <GuestProductDetailPage /> },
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
    element: <BlockConsoleRoles><BuyerProfilePage /></BlockConsoleRoles>,
  },
  {
    path: '/buyer/profile/update',
    element: <BlockConsoleRoles><BuyerProfilePage /></BlockConsoleRoles>,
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
  { path: '/buyer/products', element: <BlockConsoleRoles><ComingSoonPage /></BlockConsoleRoles> },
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
    path: '/seller/inventory/:productId/edit',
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
  {
    path: '/staff',
    element: <RoleGuard role="STAFF"><ConsoleLayout /></RoleGuard>,
    children: [
      { index: true, element: <Navigate to="/staff/home" replace /> },
      { path: 'home', element: <StaffHomePage /> },
      // Đường dẫn cũ của hàng đợi; 'review' là route tĩnh nên không bị nhầm với :auctionId
      { path: 'auctions', element: <Navigate to={STAFF_REVIEW_PATH} replace /> },
      { path: 'auctions/review', element: <StaffAuctionReviewPage /> },
      { path: 'auctions/:auctionId', element: <StaffAuctionDetailPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: '/admin',
    element: <RoleGuard role="ADMIN"><ConsoleLayout /></RoleGuard>,
    children: [
      { index: true, element: <Navigate to="/admin/dashboard" replace /> },
      { path: 'dashboard', element: <AdminDashboardPage /> },
      { path: 'staff/new', element: <AdminCreateStaffPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  // Đường dẫn lạ trong khu Buyer/Seller: Staff/Admin về console, còn lại vẫn là 404
  { path: '/buyer/*', element: <BlockConsoleRoles><NotFoundPage /></BlockConsoleRoles> },
  { path: '/seller/*', element: <BlockConsoleRoles><NotFoundPage /></BlockConsoleRoles> },
  { path: '*', element: <NotFoundPage /> },
])
