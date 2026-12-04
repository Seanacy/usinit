import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SITE_URL, money, supabase, useSession, useStats } from '../lib/supabase'
import { Notice } from '../components/Layout'

// Hidden page (not in the menu): how holders earn more by bringing people in.
// Linked from the holder account page and the "this code is yours" screen.
export default function Earn() {
  const session = useSession()
  const stats = useStats()
  const [me, setMe] = useState(null)
  useEffect(() => { if (session) supabase.rpc('my_earn_more').then(({ data }) => setMe(data || null)) }, [session?.user?.id]) // eslint-disable-line
  const giveOnly = stats?.settings?.scan_give_only === true
  const supportLink = me?.code ? `${SITE_URL}/support?holder=${me.code}` : null

  return (
    <div className="mx-auto max-w-xl space-y-5 px-4 py-8">
      <div>
        <h1 className="h1">💰 Earn more with Us In It</h1>
        <p className="mt-2 text-lg">3 ways to earn money without holding your sign.</p>
      </div>

      {me && <MyNumbers me={me} />}

      <div className="card space-y-3">
        <h2 className="h2">1. Bring a supporter</h2>
        <p>Show someone your QR code. They tap <b>"Support every week."</b> You get money from <b>every weekly payment</b> until their plan ends.</p>
        <table className="w-full text-left">
          <thead><tr className="border-b"><th className="py-1">They give each week</th><th className="py-1">You get each week</th></tr></thead>
          <tbody>
            {[[5, 1], [10, 3], [20, 5], [50, 10]].map(([a, b]) => <tr key={a} className="border-b last:border-0"><td className="py-1">${a}</td><td className="py-1 font-extrabold">${b}</td></tr>)}
          </tbody>
        </table>
        <p className="muted text-sm">Plans last 3, 6, 9 or 12 months. A 12-month $20 plan pays you $260.</p>
        {supportLink && (
          <div className="rounded-xl bg-neutral-100 p-3 dark:bg-neutral-800">
            <p className="text-sm font-bold">Your supporter link</p>
            <p className="break-all font-mono text-sm">{supportLink}</p>
          </div>
        )}
      </div>

      <div className="card space-y-3">
        <h2 className="h2">2. Bring a holder</h2>
        <p>Know someone who needs to earn? Bring them in. When they claim their code, they type <b>your holder number</b>.</p>
        <p>You get <b>5¢</b> every time their sign gets a paid scan. It keeps going as long as they keep holding their sign.</p>
        <p className="muted text-sm">If they get 0 scans for 3 weeks in a row, it stops for good.</p>
        {giveOnly && <p className="muted text-sm">Right now we're in Give $3 mode, so scans don't pay yet. Your nickels start when paid scans come back.</p>}
      </div>

      <div className="card space-y-3">
        <h2 className="h2">3. Become a Team Lead</h2>
        <p>Bring in <b>5 holders</b> who each get <b>20+ scans a week</b>. Only 5 Team Leads in Minnesota.</p>
        <p>You get your nickels <b>plus 40¢ a week</b> for each busy holder on your team.</p>
        <p>Your job: hand out codes, check on your holders, and help with lost signs.</p>
        <p className="muted text-sm">If none of your holders are busy for 4 weeks, your spot goes to the next person on the waitlist.</p>
      </div>

      <p className="muted text-sm">You never pay to join. You only earn from the people you bring in yourself. Earnings show up in your account and cash out like your scan money.</p>

      {!session && <Link to="/login" className="btn-orange block w-full py-4 text-center text-lg">Log in to see your numbers</Link>}
    </div>
  )
}

function MyNumbers({ me }) {
  const e = me.earned || {}
  const tl = { active: '⭐ You are a Team Lead', waitlist: '⏳ You are on the Team Lead waitlist' }[me.team_lead]
  return (
    <div className="card border-2 border-orange space-y-2">
      <p className="text-lg font-extrabold">Your numbers</p>
      {tl && <p className="font-bold">{tl}</p>}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-neutral-100 p-2 dark:bg-neutral-800"><p className="text-2xl font-extrabold">{me.recruits}</p><p className="text-xs">Holders you brought</p></div>
        <div className="rounded-xl bg-neutral-100 p-2 dark:bg-neutral-800"><p className="text-2xl font-extrabold">{me.recruits_active}</p><p className="text-xs">Busy this week</p></div>
        <div className="rounded-xl bg-neutral-100 p-2 dark:bg-neutral-800"><p className="text-2xl font-extrabold">{me.supporters}</p><p className="text-xs">Weekly supporters</p></div>
      </div>
      <p className="text-sm">Earned so far: <b>{money((e.recruit || 0) + (e.supporter || 0) + (e.team || 0))}</b> (holders {money(e.recruit || 0)}, supporters {money(e.supporter || 0)}, Team Lead {money(e.team || 0)})</p>
    </div>
  )
}

// Card for the holder account page: link to /earn, plus "Who brought you?" for new holders.
export function EarnMoreCard() {
  const [me, setMe] = useState(null)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState(null)
  const load = () => supabase.rpc('my_earn_more').then(({ data }) => setMe(data || null))
  useEffect(() => { load() }, [])
  async function save(ev) {
    ev.preventDefault(); setMsg(null)
    const { data, error } = await supabase.rpc('set_my_recruiter', { p_code: code })
    if (error || !data?.ok) return setMsg({ kind: 'error', text: data?.error || error?.message || 'Try again.' })
    setMsg({ kind: 'ok', text: `Saved. Holder #${data.recruiter_code} brought you.` }); load()
  }
  return (
    <div className="card space-y-3">
      <Link to="/earn" className="block">
        <p className="text-lg font-extrabold">💰 Earn more: bring people in →</p>
        <p className="muted text-sm">Get paid when people you bring give or hold signs.</p>
      </Link>
      {me?.can_set_recruiter && (
        <form onSubmit={save} className="space-y-2 border-t pt-3 dark:border-neutral-700">
          <label className="block font-bold" htmlFor="rec-code">Did another holder bring you? Type their number.</label>
          <div className="flex gap-2">
            <input id="rec-code" className="input" inputMode="numeric" placeholder="1234" value={code} onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))} />
            <button type="submit" className="btn-black shrink-0 px-4" disabled={code.length !== 4}>Save</button>
          </div>
        </form>
      )}
      {me?.recruited_by_code && <p className="muted text-sm">Holder #{me.recruited_by_code} brought you.</p>}
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </div>
  )
}
