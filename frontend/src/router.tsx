import { BuyerWalletPage } from './pages/buyer/BuyerWalletPage'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { GuestOnly } from './components/layout/GuestOnly'
import { LegacyRedirect } from './components/layout/LegacyRedirect'
import { ComingSoonPage } from './pages/system/ComingSoonPage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { BuyerDashboardPage } from './pages/buyer/BuyerDashboardPage'
import { LoginPage } from './pages/auth/LoginPage'
import { InternalLoginPage } from './pages/auth/InternalLoginPage'
import { NotFoundPage } from './pages/system/NotFoundPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { VerifyOtpPage } from './pages/auth/VerifyOtpPage'
import { SellerDashboardPage } from './pages/seller/SellerDashboardPage'
import { SellerOrdersPage } from './pages/seller/SellerOrdersPage'
import { SellerOrderDetailPage } from './pages/seller/SellerOrderDetailPage'
import { SellerRevenuePage } from './pages/seller/SellerRevenuePage'
import { SellerAccountProfilePage } from './pages/seller/SellerProfilePage'
import { SellerTrustPage } from './pages/seller/SellerTrustPage'
import { SellerInventoryPage } from './pages/seller/SellerInventoryPage'
import { SellerProductFormPage } from './pages/seller/SellerProductFormPage'
import { SellerProductDetailPage } from './pages/seller/SellerProductDetailPage'
import { BlockConsoleRoles, RoleGuard, RoleHomeRoute } from './components/layout/RoleHomeRoutes'
import { ConsoleLayout } from './components/layout/ConsoleLayout'
import { StaffHomePage } from './pages/staff/StaffHomePage'
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage'
import { AdminCreateStaffPage } from './pages/admin/AdminCreateStaffPage'
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage'
import { AdminStaffPage } from './pages/admin/AdminStaffPage'
import { AdminTasksPage } from './pages/admin/AdminTasksPage'
import { AdminAuditLogPage } from './pages/admin/AdminAuditLogPage'
import { AdminPermissionsPage } from './pages/admin/AdminPermissionsPage'
import { AdminInterventionsPage } from './pages/admin/AdminInterventionsPage'
import { AdminWebhooksPage } from './pages/admin/AdminWebhooksPage'
import { AdminJobsPage } from './pages/admin/AdminJobsPage'
import { AdminFeeTiersPage } from './pages/admin/AdminFeeTiersPage'
import { AdminTemplatesPage } from './pages/admin/AdminTemplatesPage'
import { AdminWinnerPaymentsPage } from './pages/admin/AdminWinnerPaymentsPage'
import { StaffReviewQueuePage } from './pages/staff/review/StaffReviewQueuePage'
import { StaffReviewDetailPage } from './pages/staff/review/StaffReviewDetailPage'
import { StaffReviewHistoryPage } from './pages/staff/review/StaffReviewHistoryPage'
import { StaffInboundOrdersPage } from './pages/staff/warehouse/StaffInboundOrdersPage'
import { StaffOutboundPage } from './pages/staff/warehouse/StaffOutboundPage'
import { StaffInboundReceivePage } from './pages/staff/warehouse/StaffInboundReceivePage'
import { StaffReturnsPage } from './pages/staff/warehouse/StaffReturnsPage'
import { StaffConsignmentQueuePage } from './pages/staff/auction/StaffConsignmentQueuePage'
import { StaffAppraisalPage } from './pages/staff/auction/StaffAppraisalPage'
import { StaffAuctionMonitorPage } from './pages/staff/auction/StaffAuctionMonitorPage'
import { StaffSessionSetupPage } from './pages/staff/auction/StaffSessionSetupPage'
import { StaffSessionListPage } from './pages/staff/auction/StaffSessionListPage'
import { StaffFinancePayoutsPage } from './pages/staff/finance/StaffFinancePayoutsPage'
import { StaffFinanceCodPage } from './pages/staff/finance/StaffFinanceCodPage'
import { StaffFinanceRefundsPage } from './pages/staff/finance/StaffFinanceRefundsPage'
import { StaffFinanceReportsPage } from './pages/staff/finance/StaffFinanceReportsPage'
import { StaffFinanceIncidentsPage } from './pages/staff/finance/StaffFinanceIncidentsPage'
import { StaffInventoryAdjustmentsPage } from './pages/staff/warehouse/StaffInventoryAdjustmentsPage'
import { BuyerAddressBookPage } from './pages/buyer/BuyerAddressBookPage'
import { SellerRelistPage } from './pages/seller/SellerRelistPage'
import { SellerInboundTrackingPage } from './pages/seller/SellerInboundTrackingPage'
import { SellerConsignmentReturnPage } from './pages/seller/SellerConsignmentReturnPage'
import { SearchPage } from './pages/guest/SearchPage'
import { AuctionRulesPage } from './pages/guest/AuctionRulesPage'
import { SellerProfilePage } from './pages/guest/SellerProfilePage'
import { StaffFinancePayoutDetailPage } from './pages/staff/finance/StaffFinancePayoutDetailPage'
import { StaffSupportComplaintsPage } from './pages/staff/support/StaffSupportComplaintsPage'
import { StaffSupportComplaintDetailPage } from './pages/staff/support/StaffSupportComplaintDetailPage'
import { STAFF_REVIEW_PATH, STAFF_WAREHOUSE_PATHS } from './utils/staffPaths'
import { StaffGroupGuard } from './components/layout/StaffGroupGuard'
import { BuyerBidHistoryPage } from './pages/buyer/BuyerBidHistoryPage'
import { SellerAuctionsPage } from './pages/seller/SellerAuctionsPage'
import { SellerAuctionDetailPage } from './pages/seller/SellerAuctionDetailPage'
import { SellerConsignmentsPage } from './pages/seller/SellerConsignmentsPage'
import { SellerConsignmentDetailPage } from './pages/seller/SellerConsignmentDetailPage'
import { BuyerProfilePage } from './pages/buyer/BuyerProfilePage'
import { BuyerAuctionsPage } from './pages/buyer/BuyerAuctionsPage'
import { BuyerAuctionRoomPage } from './pages/buyer/BuyerAuctionRoomPage'
import { BuyerAuctionPaymentPage } from './pages/buyer/BuyerAuctionPaymentPage'
import { BuyerCartPage } from './pages/buyer/BuyerCartPage'
import { BuyerCartCheckoutPage } from './pages/buyer/BuyerCartCheckoutPage'
import { BuyerCheckoutStatusPage } from './pages/buyer/BuyerCheckoutStatusPage'
import { BuyerDirectCartPage } from './pages/buyer/BuyerDirectCartPage'
import { BuyerDirectOrdersPage } from './pages/buyer/BuyerDirectOrdersPage'
import { SellerDirectOrdersPage } from './pages/seller/SellerDirectOrdersPage'
import { VnpayReturnSwitch } from './components/layout/VnpayReturnSwitch'
import { StaffTasksPage } from './pages/staff/StaffTasksPage'
import { AdminReputationPage } from './pages/admin/AdminReputationPage'
import { BuyerReputationPage } from './pages/buyer/BuyerReputationPage'
import { StaffPremiumCheckPage } from './pages/staff/auction/StaffPremiumCheckPage'
import { StaffAuctionCancelPage } from './pages/staff/auction/StaffAuctionCancelPage'
import { StaffConsignmentReturnsPage } from './pages/staff/warehouse/StaffConsignmentReturnsPage'
import { StaffDirectOrdersPage } from './pages/staff/warehouse/StaffDirectOrdersPage'
import { StaffWarehouseMapPage } from './pages/staff/warehouse/StaffWarehouseMapPage'
import { StaffReputationAppealsPage } from './pages/staff/support/StaffReputationAppealsPage'
import { StaffOrderCancellationsPage } from './pages/staff/support/StaffOrderCancellationsPage'
import { BuyerDirectReturnCreatePage } from './pages/buyer/BuyerDirectReturnCreatePage'
import { SellerReturnsPage } from './pages/seller/SellerReturnsPage'
import { SellerWalletPage } from './pages/seller/SellerWalletPage'
import { BuyerBuyNowPage } from './pages/buyer/BuyerBuyNowPage'
import { BuyerShopPage } from './pages/buyer/BuyerShopPage'
import { BuyerWatchlistPage } from './pages/buyer/BuyerWatchlistPage'
import { BuyerProductDetailPage } from './pages/buyer/BuyerProductDetailPage'
import { BuyerOrdersPage } from './pages/buyer/BuyerOrdersPage'
import { BuyerOrderDetailPage } from './pages/buyer/BuyerOrderDetailPage'
import { BuyerReturnCreatePage } from './pages/buyer/BuyerReturnCreatePage'
import { BuyerReturnsPage } from './pages/buyer/BuyerReturnsPage'
import { AboutPage } from './pages/guest/AboutPage'
import { GuidePage } from './pages/guest/GuidePage'
import { CategoriesPage } from './pages/guest/CategoriesPage'
import { CategoryDetailPage } from './pages/guest/CategoryDetailPage'
import { AuctionsPage } from './pages/guest/AuctionsPage'
import { GuestAuctionDetailPage } from './pages/guest/GuestAuctionDetailPage'
import { BuyNowPage } from './pages/guest/BuyNowPage'
import { GuestProductDetailPage } from './pages/guest/GuestProductDetailPage'
import { LegalPage } from './pages/guest/LegalPage'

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
  { path: '/mua-tren-san', element: <BuyNowPage /> },
  { path: '/mua-tren-san/:productId', element: <GuestProductDetailPage /> },
  // Đường dẫn cũ trước khi kênh giá cố định đổi tên thành "Mua trên sàn" (Đặc tả v0.8, mục 4)
  { path: '/mua-ngay/*', element: <LegacyRedirect from="/mua-ngay" to="/mua-tren-san" /> },
  { path: '/tim-kiem', element: <SearchPage /> },
  { path: '/quy-che', element: <AuctionRulesPage /> },
  { path: '/dieu-khoan-su-dung', element: <LegalPage doc="terms" /> },
  { path: '/chinh-sach-bao-mat', element: <LegalPage doc="privacy" /> },
  { path: '/nguoi-ban/:sellerId', element: <SellerProfilePage /> },
  {
    path: '/buyer/home',
    element: <RoleGuard role="BUYER"><BuyerDashboardPage /></RoleGuard>,
  },
  {
    path: '/buyer/auctions',
    element: <RoleGuard role="BUYER"><BuyerAuctionsPage /></RoleGuard>,
  },{
    path: '/buyer/history',
    element: <RoleGuard role="BUYER"><BuyerBidHistoryPage /></RoleGuard>,
  },
  {
    path: '/buyer/profile',
    element: <BlockConsoleRoles><BuyerProfilePage /></BlockConsoleRoles>,
  },
  {
    path: '/buyer/addresses',
    element: <BlockConsoleRoles><BuyerAddressBookPage /></BlockConsoleRoles>,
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
      { path: '/noi-bo/quen-mat-khau', element: <ForgotPasswordPage portal="internal" /> },
    ],
  },
  // Cổng nội bộ Staff/Admin: tự xử lý trường hợp đã đăng nhập (màn thành công / sai phân vùng) nên không bọc GuestOnly
  { path: '/noi-bo/dang-nhap', element: <InternalLoginPage /> },
  { path: '/cart', element: <Navigate to="/buyer/cart" replace /> },
  { path: '/buyer/products', element: <BlockConsoleRoles><ComingSoonPage /></BlockConsoleRoles> },
  // Trạng thái checkout (chờ VNPAY / đã thanh toán). Đặt VNPAY_RETURN_URL của backend trỏ về đây
  { path: '/buyer/payment', element: <RoleGuard role="BUYER"><VnpayReturnSwitch><BuyerCheckoutStatusPage /></VnpayReturnSwitch></RoleGuard> },
  // Mua trên sàn: giỏ nhiều người bán và đơn (v0.8 mục 4)
  { path: '/buyer/uy-tin', element: <RoleGuard role="BUYER"><BuyerReputationPage /></RoleGuard> },
  { path: '/buyer/gio-hang', element: <RoleGuard role="BUYER"><BuyerDirectCartPage /></RoleGuard> },
  { path: '/buyer/don-mua-tren-san', element: <RoleGuard role="BUYER"><BuyerDirectOrdersPage /></RoleGuard> },
  { path: '/buyer/don-mua-tren-san/:orderId', element: <RoleGuard role="BUYER"><BuyerDirectOrdersPage /></RoleGuard> },
  { path: '/buyer/orders', element: <RoleGuard role="BUYER"><BuyerOrdersPage /></RoleGuard> },
  { path: '/buyer/orders/:auctionId', element: <RoleGuard role="BUYER"><BuyerOrderDetailPage /></RoleGuard> },
  { path: '/buyer/orders/:auctionId/tra-hang', element: <RoleGuard role="BUYER"><BuyerReturnCreatePage /></RoleGuard> },
  { path: '/buyer/returns', element: <RoleGuard role="BUYER"><BuyerReturnsPage /></RoleGuard> },
  { path: '/buyer/tra-hang/moi', element: <RoleGuard role="BUYER"><BuyerDirectReturnCreatePage /></RoleGuard> },
  { path: '/buyer/mua-tren-san', element: <RoleGuard role="BUYER"><BuyerBuyNowPage /></RoleGuard> },
  { path: '/buyer/cua-hang/:sellerId', element: <RoleGuard role="BUYER"><BuyerShopPage /></RoleGuard> },
  { path: '/buyer/theo-doi', element: <RoleGuard role="BUYER"><BuyerWatchlistPage /></RoleGuard> },
  { path: '/buyer/mua-tren-san/:productId', element: <RoleGuard role="BUYER"><BuyerProductDetailPage /></RoleGuard> },
  { path: '/buyer/mua-ngay/*', element: <LegacyRedirect from="/buyer/mua-ngay" to="/buyer/mua-tren-san" /> },
  // Giỏ lô đấu giá: lô đã thắng chờ thanh toán, thanh toán nhiều lô một lần
  { path: '/buyer/cart', element: <RoleGuard role="BUYER"><BuyerCartPage /></RoleGuard> },
  { path: '/buyer/cart/thanh-toan', element: <RoleGuard role="BUYER"><BuyerCartCheckoutPage /></RoleGuard> },
  { path: '/buyer/wallet', element: <RoleGuard role="BUYER"><BuyerWalletPage /></RoleGuard> },
  { path: '/auction/:auctionId', element: <RoleGuard role="BUYER"><BuyerAuctionRoomPage /></RoleGuard> },
  { path: '/auction/:auctionId/pay', element: <RoleGuard role="BUYER"><BuyerAuctionPaymentPage /></RoleGuard> },
  {
    path: '/seller/dashboard',
    element: <RoleGuard role="SELLER"><SellerDashboardPage /></RoleGuard>,
  },
  {
    path: '/seller/inventory',
    element: <RoleGuard role="SELLER"><SellerInventoryPage /></RoleGuard>,
  },
  {
    path: '/seller/inventory/new',
    element: <RoleGuard role="SELLER"><SellerProductFormPage /></RoleGuard>,
  },
  {
    path: '/seller/inventory/:productId/edit',
    element: <RoleGuard role="SELLER"><SellerProductFormPage /></RoleGuard>,
  },
  {
    path: '/seller/inventory/:productId',
    element: <RoleGuard role="SELLER"><SellerProductDetailPage /></RoleGuard>,
  },
  {
    path: '/seller/consignments',
    element: <RoleGuard role="SELLER"><SellerConsignmentsPage /></RoleGuard>,
  },
  {
    path: '/seller/consignments/:consignmentId',
    element: <RoleGuard role="SELLER"><SellerConsignmentDetailPage /></RoleGuard>,
  },
  {
    path: '/seller/consignments/:consignmentId/relist',
    element: <RoleGuard role="SELLER"><SellerRelistPage /></RoleGuard>,
  },
  {
    path: '/seller/consignments/:consignmentId/inbound',
    element: <RoleGuard role="SELLER"><SellerInboundTrackingPage /></RoleGuard>,
  },
  {
    path: '/seller/consignments/:consignmentId/return',
    element: <RoleGuard role="SELLER"><SellerConsignmentReturnPage /></RoleGuard>,
  },
  {
    path: '/seller/auctions',
    element: <RoleGuard role="SELLER"><SellerAuctionsPage /></RoleGuard>,
  },
  {
    path: '/seller/auction/:auctionId',
    element: <RoleGuard role="SELLER"><SellerAuctionDetailPage /></RoleGuard>,
  },
  {
    // Seller không tự tạo phiên (BR-INV-06, §9): đăng ký dịch vụ ký gửi thay thế
    path: '/seller/auction/create',
    element: <Navigate to="/seller/consignments" replace />,
  },
  {
    path: '/seller/auction/:auctionId/edit',
    element: <Navigate to="/seller/consignments" replace />,
  },
  {
    path: '/staff',
    element: <RoleGuard role="STAFF"><ConsoleLayout /></RoleGuard>,
    children: [
      { index: true, element: <Navigate to="/staff/home" replace /> },
      { path: 'home', element: <StaffHomePage /> },
      { path: 'tasks', element: <StaffTasksPage /> },
      // REVIEW: hàng đợi chung và chi tiết yêu cầu kiểm duyệt sản phẩm
      { path: 'review', element: <StaffGroupGuard area="review"><StaffReviewQueuePage /></StaffGroupGuard> },
      { path: 'review/history', element: <StaffGroupGuard area="review"><StaffReviewHistoryPage /></StaffGroupGuard> },
      { path: 'review/:requestId', element: <StaffGroupGuard area="review"><StaffReviewDetailPage /></StaffGroupGuard> },
      // KHO & VẬN HÀNH (nhóm OPERATIONS)
      // key khác nhau để hai mục không dùng chung state bộ lọc khi chuyển qua lại
      // "Đơn gửi kho" cũ đã gộp vào "Nhập kho": giữ đường dẫn cũ để link/bookmark không gãy
      { path: 'warehouse/consignments', element: <Navigate to={STAFF_WAREHOUSE_PATHS.inbound} replace /> },
      { path: 'warehouse/inbound', element: <StaffGroupGuard area="warehouse"><StaffInboundOrdersPage /></StaffGroupGuard> },
      { path: 'warehouse/inbound/:orderId', element: <StaffGroupGuard area="warehouse"><StaffInboundReceivePage /></StaffGroupGuard> },
      { path: 'warehouse/outbound', element: <StaffGroupGuard area="warehouse"><StaffOutboundPage /></StaffGroupGuard> },
      { path: 'warehouse/returns', element: <StaffGroupGuard area="warehouse"><StaffReturnsPage /></StaffGroupGuard> },
      { path: 'warehouse/adjustments', element: <StaffGroupGuard area="warehouse"><StaffInventoryAdjustmentsPage /></StaffGroupGuard> },
      { path: 'warehouse/map', element: <StaffGroupGuard area="warehouse"><StaffWarehouseMapPage /></StaffGroupGuard> },
      { path: 'warehouse/consignment-returns', element: <StaffGroupGuard area="warehouse"><StaffConsignmentReturnsPage /></StaffGroupGuard> },
      { path: 'warehouse/direct-orders', element: <StaffGroupGuard area="warehouse"><StaffDirectOrdersPage /></StaffGroupGuard> },
      // ĐẤU GIÁ (nhóm AUCTION)
      { path: 'auction/consignments', element: <StaffGroupGuard area="auction"><StaffConsignmentQueuePage /></StaffGroupGuard> },
      { path: 'auction/pricing', element: <StaffGroupGuard area="auction"><StaffAppraisalPage /></StaffGroupGuard> },
      { path: 'auction/monitor', element: <StaffGroupGuard area="auction"><StaffAuctionMonitorPage /></StaffGroupGuard> },
      { path: 'auction/premium-check', element: <StaffGroupGuard area="auction"><StaffPremiumCheckPage /></StaffGroupGuard> },
      { path: 'auction/cancellations', element: <StaffGroupGuard area="auction"><StaffAuctionCancelPage /></StaffGroupGuard> },
      // Lên lịch phiên = cấu hình & xuất bản phiên mới; đường dẫn cũ chuyển về đây
      { path: 'auction/schedule', element: <StaffGroupGuard area="auction"><StaffSessionSetupPage /></StaffGroupGuard> },
      { path: 'auction/sessions/new', element: <Navigate to="/staff/auction/schedule" replace /> },
      { path: 'auction/sessions', element: <StaffGroupGuard area="auction"><StaffSessionListPage /></StaffGroupGuard> },
      // TÀI CHÍNH (nhóm FINANCE) — dashboard nằm ở /staff/home
      { path: 'finance/payouts', element: <StaffGroupGuard area="finance"><StaffFinancePayoutsPage /></StaffGroupGuard> },
      { path: 'finance/payouts/:payoutId', element: <StaffGroupGuard area="finance"><StaffFinancePayoutDetailPage /></StaffGroupGuard> },
      { path: 'finance/cod', element: <StaffGroupGuard area="finance"><StaffFinanceCodPage /></StaffGroupGuard> },
      { path: 'finance/refunds', element: <StaffGroupGuard area="finance"><StaffFinanceRefundsPage /></StaffGroupGuard> },
      { path: 'finance/reports', element: <StaffGroupGuard area="finance"><StaffFinanceReportsPage /></StaffGroupGuard> },
      { path: 'finance/incidents', element: <StaffGroupGuard area="finance"><StaffFinanceIncidentsPage /></StaffGroupGuard> },
      // Đặc tả v0.8 bỏ duyệt kép giải ngân (BR-FIN-03): đường dẫn cũ chuyển về trang Giải ngân
      { path: 'finance/approvals', element: <Navigate to="/staff/finance/payouts" replace /> },
      // CHĂM SÓC KHÁCH HÀNG (nhóm SUPPORT) — dashboard nằm ở /staff/home
      { path: 'support/complaints', element: <StaffGroupGuard area="support"><StaffSupportComplaintsPage /></StaffGroupGuard> },
      { path: 'support/complaints/:complaintId', element: <StaffGroupGuard area="support"><StaffSupportComplaintDetailPage /></StaffGroupGuard> },
      { path: 'support/reputation-appeals', element: <StaffGroupGuard area="support"><StaffReputationAppealsPage /></StaffGroupGuard> },
      { path: 'support/order-cancellations', element: <StaffGroupGuard area="support"><StaffOrderCancellationsPage /></StaffGroupGuard> },
      // Đường dẫn cũ (kiểm duyệt phiên đấu giá đã bỏ theo đặc tả v0.7) chuyển về hàng đợi REVIEW
      { path: 'auctions/*', element: <Navigate to={STAFF_REVIEW_PATH} replace /> },
      { path: 'auctions', element: <Navigate to={STAFF_REVIEW_PATH} replace /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: '/admin',
    element: <RoleGuard role="ADMIN"><ConsoleLayout /></RoleGuard>,
    children: [
      { index: true, element: <Navigate to="/admin/dashboard" replace /> },
      // Dashboard điều hành 5 nhóm Staff; số liệu kinh doanh chuyển sang /admin/business
      { path: 'dashboard', element: <AdminOverviewPage /> },
      { path: 'business', element: <AdminDashboardPage /> },
      { path: 'staff', element: <AdminStaffPage /> },
      { path: 'staff/new', element: <AdminCreateStaffPage /> },
      { path: 'permissions', element: <AdminPermissionsPage /> },
      { path: 'tasks', element: <AdminTasksPage /> },
      { path: 'audit-logs', element: <AdminAuditLogPage /> },
      { path: 'interventions', element: <AdminInterventionsPage /> },
      { path: 'webhooks', element: <AdminWebhooksPage /> },
      { path: 'jobs', element: <AdminJobsPage /> },
      { path: 'fee-tiers', element: <AdminFeeTiersPage /> },
      { path: 'notification-templates', element: <AdminTemplatesPage /> },
      { path: 'winner-payments', element: <AdminWinnerPaymentsPage /> },
      { path: 'reputation', element: <AdminReputationPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  // Đường dẫn lạ trong khu Buyer/Seller: Staff/Admin về console, còn lại vẫn là 404
  { path: '/buyer/*', element: <BlockConsoleRoles><NotFoundPage /></BlockConsoleRoles> },
  { path: '/seller/orders', element: <RoleGuard role="SELLER"><SellerOrdersPage /></RoleGuard> },
  { path: '/seller/tra-hang', element: <RoleGuard role="SELLER"><SellerReturnsPage /></RoleGuard> },
  { path: '/seller/don-mua-tren-san', element: <RoleGuard role="SELLER"><SellerDirectOrdersPage /></RoleGuard> },
  { path: '/seller/don-mua-tren-san/:orderId', element: <RoleGuard role="SELLER"><SellerDirectOrdersPage /></RoleGuard> },
  { path: '/seller/orders/:auctionId', element: <RoleGuard role="SELLER"><SellerOrderDetailPage /></RoleGuard> },
  { path: '/seller/revenue', element: <RoleGuard role="SELLER"><SellerRevenuePage /></RoleGuard> },
  { path: '/seller/wallet', element: <RoleGuard role="SELLER"><SellerWalletPage /></RoleGuard> },
  { path: '/seller/profile', element: <RoleGuard role="SELLER"><SellerAccountProfilePage /></RoleGuard> },
  { path: '/seller/trust', element: <RoleGuard role="SELLER"><SellerTrustPage /></RoleGuard> },
  { path: '/seller/*', element: <BlockConsoleRoles><NotFoundPage /></BlockConsoleRoles> },
  { path: '*', element: <NotFoundPage /> },
])
