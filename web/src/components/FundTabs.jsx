import { NavLink } from 'react-router-dom'
import { SHOW_FUND_NUMBERS } from '../lib/flags'

// Tabs at the top of the Fund pages: Community Fund and Ad Fund.
// Hidden while SHOW_FUND_NUMBERS is off (the Ad Fund page is hidden then too).
export default function FundTabs() {
  if (!SHOW_FUND_NUMBERS) return null
  const tab = ({ isActive }) => `flex-1 rounded-xl py-3 text-center font-extrabold ${isActive ? 'bg-orange text-ink' : 'bg-neutral-100 dark:bg-neutral-800'}`
  return (
    <div className="mb-6 flex gap-2">
      <NavLink end to="/fund" className={tab}>Community Fund</NavLink>
      <NavLink to="/fund/ads" className={tab}>Ad Fund</NavLink>
    </div>
  )
}
