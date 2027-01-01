import { Link } from 'react-router-dom'
import { money, useStats } from '../lib/supabase'
import { getImpact } from '../lib/impact'
import { SHOW_FUND_NUMBERS } from '../lib/flags'

export function GoalTracker({ stats, compact }) {
  if (!stats || !SHOW_FUND_NUMBERS) return null
  const raised = stats.raised_cents || 0
  const goal = stats.launch_goal_cents || 500000
  const pct = Math.min(100, Math.round((raised / goal) * 100))
  return (
    <div className={compact ? '' : 'card'}>
      <p className="font-bold">
        Beta goal: {money(goal)} pays for our first {Math.floor(goal / (stats.price_per_scan_cents || 50)).toLocaleString()} scans.
      </p>
      <p className="text-sm">
        {money(raised)} raised so far{stats.supporters ? ` from ${stats.supporters} supporter${stats.supporters === 1 ? '' : 's'}` : ''}.
      </p>
      <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-3 rounded-full bg-orange" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

const Step = ({ n, title }) => (
  <div className="flex items-start gap-3">
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange font-extrabold text-ink">{n}</div>
    <p className="pt-1 font-bold">{title}</p>
  </div>
)

export default function Home() {
  const stats = useStats()
  const impact = getImpact()
  const s = stats?.settings || {}
  const headline = s.home_headline || 'Local people and businesses sponsor kindness. Locals get paid to share it.'
  const sub = s.home_subline || 'Every scan of an Us In It code shows a positive local message, and the person holding it gets paid. Go Online. Get Scans.'
  const launch = s.home_launch_line || "We're launching now. Supporters are funding scans until local businesses come on board."
  return (
    <div>
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-5xl px-4 pb-10 pt-8 sm:pt-14">
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">{headline}</h1>
          <p className="mt-4 max-w-2xl text-lg text-neutral-300">{sub}</p>
          {impact && impact.allScans > 0 && (
            <p className="mt-4 inline-block rounded-xl bg-orange px-4 py-2 font-extrabold text-ink">
              {impact.monthPeople > 0 ? `You've helped ${impact.monthPeople} ${impact.monthPeople === 1 ? 'person' : 'people'} this month 💛` : `You've helped ${impact.allPeople} ${impact.allPeople === 1 ? 'person' : 'people'} so far 💛`}
            </p>
          )}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <Step n="1" title="A local person or business sponsors a kind message for their neighborhood." />
            <Step n="2" title="A holder carries the QR code. People scan it and see the message." />
            <Step n="3" title="The holder gets paid for every scan." />
          </div>
          {s.launch_line_on !== false && <p className="mt-5 rounded-xl border border-orange/50 px-4 py-3 text-sm text-orange">{launch}</p>}
          <h2 className="mt-8 text-2xl font-extrabold">Which one are you?</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Link to="/advertise" className="block rounded-2xl bg-white p-4 text-ink hover:bg-neutral-200">
              <span className="block text-xl font-black">I'm a local business</span>
              <span className="mt-1 block text-sm">Low cost local advertising in Minneapolis. Put your message in front of real people. You pay only for real scans.</span>
              <span className="btn-orange mt-3 w-full">Sponsor kindness</span>
            </Link>
            <Link to="/holder" className="block rounded-2xl bg-white p-4 text-ink hover:bg-neutral-200">
              <span className="block text-xl font-black">I want to earn</span>
              <span className="mt-1 block text-sm">Get a free QR code. Get paid for every real scan. A simple way to earn extra money in the Twin Cities.</span>
              <span className="btn-orange mt-3 w-full">Start earning</span>
            </Link>
            <Link to="/support" className="block rounded-2xl bg-white p-4 text-ink hover:bg-neutral-200">
              <span className="block text-xl font-black">I want to help</span>
              <span className="mt-1 block text-sm">Fund scans so holders get paid while local businesses come on board.</span>
              <span className="btn-orange mt-3 w-full">Support the launch</span>
            </Link>
          </div>
          <Link to="/how" className="mt-4 inline-block font-bold text-white underline hover:text-orange">New here? See how it works →</Link>
        </div>
      </section>

      <section className="mx-auto max-w-5xl space-y-6 px-4 py-10">
        <div className="card">
          <h2 className="h2">Just scanned a code?</h2>
          <p className="muted mt-1">Every scan is a small good deed. It costs you nothing, and the person holding the code gets paid.</p>
        </div>
        <GoalTracker stats={stats} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="card">
            <h2 className="h2">Community Fund</h2>
            <p className="muted mt-1">Pays holders for scans while businesses come on board.</p>
            {SHOW_FUND_NUMBERS && <>
              <p className="mt-3 text-3xl font-extrabold">{stats ? money(stats.fund_balance_cents) : '…'}</p>
              <p className="muted text-sm">
                {stats ? `Powers about ${Math.floor((stats.fund_balance_cents || 0) / (stats.price_per_scan_cents || 50)).toLocaleString()} more scans` : ''}
              </p>
            </>}
            <Link to="/fund" className="btn-black mt-4">Fund scans for everyone</Link>
          </div>
        </div>
      </section>
    </div>
  )
}
