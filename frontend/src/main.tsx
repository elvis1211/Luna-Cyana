import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// Biến màu --nx-* (Admin, Seller, biểu đồ giá trong phòng đấu giá) — trước đây chỉ được import ở trang Live Auctions cũ
import './styles/nexusTheme.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
