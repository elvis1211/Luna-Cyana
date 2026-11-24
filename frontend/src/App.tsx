import { useEffect, useState } from 'react'
import { RouterProvider } from 'react-router-dom'
import { AuthProvider } from './state/authStore'
import { router } from './router'
import { MAINTENANCE_EVENT } from './services/api/httpClient'
import { MaintenancePage } from './pages/system/MaintenancePage'

export default function App() {
  // Máy chủ bảo trì (httpClient phát MAINTENANCE_EVENT) thì thay toàn bộ ứng dụng bằng trang bảo trì; trang tự thử lại và tải lại khi máy chủ hoạt động
  const [maintenance, setMaintenance] = useState<{ retryAfterSeconds: number | null } | null>(null)

  useEffect(() => {
    const on = (e: Event) => setMaintenance((e as CustomEvent<{ retryAfterSeconds: number | null }>).detail ?? { retryAfterSeconds: null })
    window.addEventListener(MAINTENANCE_EVENT, on)
    return () => window.removeEventListener(MAINTENANCE_EVENT, on)
  }, [])

  return (
    <AuthProvider>
      {maintenance ? <MaintenancePage retryAfterSeconds={maintenance.retryAfterSeconds} /> : <RouterProvider router={router} />}
    </AuthProvider>
  )
}
