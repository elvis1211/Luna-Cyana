import { Link } from 'react-router-dom'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { ReviewSummaryCards } from '../components/staff/ReviewSummaryCards'
import { useAuth } from '../state/authStore'
import { STAFF_REVIEW_PATH } from '../utils/staffPaths'

export function StaffHomePage() {
  const { user } = useAuth()
  return (
    <>
      <header className="flex flex-col gap-2">
        <Eyebrow>STAFF CONSOLE</Eyebrow>
        <h1 className="font-display text-4xl font-normal leading-12 text-stone-200">Staff Dashboard</h1>
        <p className="text-sm leading-5 text-stone-300">
          Signed in as <span className="font-semibold text-stone-100">{user?.user_name}</span> ({user?.user_mail}).
        </p>
      </header>
      <ReviewSummaryCards />
      <Link to={STAFF_REVIEW_PATH} className="inline-flex items-center gap-2 self-start text-sm font-semibold text-amber-300 hover:text-amber-200">
        Open auction review <Icon name="arrow_forward" className="text-base" />
      </Link>
    </>
  )
}
