import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase, useSession } from '../lib/supabase'
import AuthBox from '../components/AuthBox'
import { Notice, Spinner } from '../components/Layout'
import { KindnessHouse, KindnessMessage } from '../components/KindnessParts'

// /k/:code is what the QR code opens.
//  - Nobody has claimed the code: the first person to scan it claims it (sign up, then name the place).
//  - Claimed: everyone sees the Host's message, with a small "Host sign in" link in the corner.
export default function KindnessScan() {
  const { code: raw } = useParams()
  const code = String(raw || '').toUpperCase()
  const [d, setD] = useState(null)
  useEffect(() => { setD(null); supabase.rpc('kindness_page', { p_code: code }).then(({ data }) => setD(data || { status: 'none' })) }, [code])
  if (!d) return <div className="min-h-[100dvh] bg-black" />
  if (d.status === 'none') return <div className="mx-auto max-w-md px-4 py-16 text-center"><h1 className="h2">This code wasn't found.</h1></div>
  if (d.status === 'open') return <ClaimKindness code={code} />
  return <Rotator d={d} />
}

// Every other scan (counted on this phone) shows an Us In It message first.
// Swipe left, or tap the arrow, to see the Host's message. Swipe right to come back.
function Rotator({ d }) {
  const [houseFirst] = useState(() => {
    if (!d.house) return false
    let n = 0
    try { n = Number(localStorage.getItem('kind_scans') || 0) + 1; localStorage.setItem('kind_scans', String(n)) } catch { n = Math.random() < 0.5 ? 1 : 2 }
    return n % 2 === 1
  })
  const [on, setOn] = useState(houseFirst ? 0 : 1)
  const [x0, setX0] = useState(null)
  if (!houseFirst) return <KindnessMessage d={d} />
  const end = (e) => {
    if (x0 === null) return
    const dx = e.changedTouches[0].clientX - x0
    setX0(null)
    if (dx < -50) setOn(1)
    else if (dx > 50) setOn(0)
  }
  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-black" onTouchStart={(e) => setX0(e.touches[0].clientX)} onTouchEnd={end}>
      <div className="flex w-[200%] transition-transform duration-300" style={{ transform: `translateX(${on === 0 ? 0 : -50}%)` }}>
        <div className="w-1/2"><KindnessHouse h={d.house} /></div>
        <div className="w-1/2"><KindnessMessage d={d} /></div>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-3 flex items-center justify-center gap-2">
        <span className={`h-2 w-2 rounded-full ${on === 0 ? 'bg-white' : 'bg-neutral-600'}`} />
        <span className={`h-2 w-2 rounded-full ${on === 1 ? 'bg-white' : 'bg-neutral-600'}`} />
      </div>
      {on === 0
        ? <button type="button" aria-label="See the Host's message" onClick={() => setOn(1)} className="fixed bottom-1 right-3 p-2 text-sm text-neutral-300">swipe ›</button>
        : <button type="button" aria-label="Back" onClick={() => setOn(0)} className="fixed bottom-1 right-3 p-2 text-sm text-neutral-300">‹ back</button>}
    </div>
  )
}


function ClaimKindness({ code }) {
  const session = useSession()
  const nav = useNavigate()
  const [f, setF] = useState({ name: '', business: '' })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)

  async function claim(e) {
    e.preventDefault(); setErr(null)
    if (f.business.trim().length < 2) return setErr('Type your business name.')
    setBusy(true)
    const { error } = await supabase.rpc('claim_kindness', { p_code: code, p_name: f.name, p_business: f.business })
    setBusy(false)
    if (error) return setErr(error.message)
    nav('/host')
  }

  return (
    <div className="min-h-[100dvh] bg-white px-4 py-10 text-ink dark:bg-ink dark:text-white">
      <div className="mx-auto max-w-md space-y-5">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-orange">Us In It · Kindness</p>
          <h1 className="h1">Claim your place</h1>
          <p className="mt-2 text-lg">This code is yours if you're first. You will write the kind message people see when they scan it. You can change it anytime.</p>
        </div>
        {session === undefined && <Spinner />}
        {session === null && <AuthBox title="Sign up to claim it" intro="Takes one minute. We email you a link to confirm." startMode="signup" simple noPhone redirectPath={`/k/${code}`} />}
        {session && (
          <form onSubmit={claim} className="card space-y-3">
            <label className="block"><span className="label">Business name</span>
              <input className="input text-lg" maxLength={30} value={f.business} onChange={(e) => setF({ ...f, business: e.target.value })} placeholder="Brownie's Barbershop" /></label>
            <label className="block"><span className="label">Your name (shows under your message)</span>
              <input className="input text-lg" maxLength={30} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Marcus, owner" /></label>
            {err && <Notice kind="error">{err}</Notice>}
            <button className="btn-orange w-full py-4 text-lg" disabled={busy}>{busy ? 'Claiming…' : 'Claim this code'}</button>
          </form>
        )}
      </div>
    </div>
  )
}
