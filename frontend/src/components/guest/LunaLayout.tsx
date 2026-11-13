import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { GuestNavbar } from '../layout/GuestNavbar'
import { LunaFooter } from './LunaInfoSections'

const SITE = 'LUNA CYANA'

/**
 * Khung chung của mọi trang khách Luna Cyana: header của guest home + footer.
 * Style Luna gói trong .luna để không ảnh hưởng các trang NEXUS khác.
 */
export function LunaLayout({ title, children, padTop = true }: { title: string; children: ReactNode; padTop?: boolean }) {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    const prev = document.title
    document.title = title ? `${title} | ${SITE}` : `${SITE} | Đấu Giá Trực Tuyến & Mua Sắm Cao Cấp`
    return () => {
      document.title = prev
    }
  }, [title])

  // Đổi trang: lên đầu trang; có #anchor thì cuộn tới mục đó (đợi một nhịp để nội dung kịp vẽ)
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0 })
      return
    }
    const id = decodeURIComponent(hash.slice(1))
    let tries = 0
    const timer = window.setInterval(() => {
      const el = document.getElementById(id)
      if (el || ++tries > 20) {
        window.clearInterval(timer)
        el?.scrollIntoView({ block: 'start' })
      }
    }, 50)
    return () => window.clearInterval(timer)
  }, [pathname, hash])

  return (
    <div className="luna min-h-screen antialiased" lang="vi">
      <GuestNavbar />
      <main className={`w-full ${padTop ? 'pt-20' : ''}`}>{children}</main>
      <LunaFooter />
    </div>
  )
}
