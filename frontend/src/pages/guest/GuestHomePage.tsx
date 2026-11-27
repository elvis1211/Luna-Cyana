import { LunaLayout } from '../../components/guest/LunaLayout'
import { LunaCategories, LunaHero, LunaSearchBar } from '../../components/guest/LunaHeroSections'
import {
  LunaEndingSoon,
  LunaFeaturedAuctions,
  LunaLiveAuctions,
  LunaMarketplace,
  LunaUpcomingAuctions,
} from '../../components/guest/LunaAuctionSections'
import { LunaFaq, LunaReasons, LunaSteps } from '../../components/guest/LunaInfoSections'
import { useGuestHomeData } from '../../components/guest/useGuestHomeData'

/**
 * Trang chủ dành cho khách (chưa đăng nhập) — hiển thị tại "/" thay vì ép sang /login.
 * Giao diện Luna Cyana theo docs/stitch/guest_home.html; header/footer dùng chung với các trang khách khác.
 */
export function GuestHomePage() {
  const data = useGuestHomeData()

  return (
    <LunaLayout title="" padTop={false}>
      <LunaHero tabs={data.tabs} categories={data.categories}>
        <LunaSearchBar categories={data.categories} />
      </LunaHero>
      <LunaCategories categories={data.categories} />
      <LunaFeaturedAuctions slice={data.featured} />
      <LunaLiveAuctions slice={data.live} liveCount={data.tabs.data?.live_now ?? null} />
      <LunaUpcomingAuctions slice={data.upcoming} />
      <LunaMarketplace slice={data.marketplace} categories={data.categories} />
      <LunaEndingSoon slice={data.endingSoon} />
      <LunaReasons />
      <LunaSteps />
      <LunaFaq />
    </LunaLayout>
  )
}
