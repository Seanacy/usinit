import { Link, useSearchParams } from 'react-router-dom'
import ImInClaim from '../components/ImInClaim'
import StayUpdated from '../components/StayUpdated'
import { money, useStats } from '../lib/supabase'

export default function Thanks() {
  const [p] = useSearchParams()
  const type = p.get('type')
  const name = p.get('name')
  const stats = useStats()
  // Gift breakdown (Give $3 / any amount): holder share, fund share, and how many future paid scans the fund share covers.
  const amt = Number(p.get('amt')) || 0, hc = Math.min(amt, Number(p.get('hc')) || 0), fundShare = amt - hc
  const perScan = Number(stats?.price_per_scan_cents) || 50
  const scans = Math.floor(fundShare / perScan)
  const title = type === 'tip' ? (amt > 0 ? `Your ${money(amt)} is on its way to ${name || 'them'}. 🧡` : `Your gift is on its way to ${name || 'them'}. 🧡`)
    : type === 'supporter' ? "You're in! 🎉 Thank you, Founding Supporter."
    : type === 'note' ? 'Thank you! 💛 Us In It reads every note, then posts it for the team.'
    : type === 'campaign' ? 'Paid! 🎉 The campaign starts once the school and Us In It approve it.'
    : type === 'card' ? 'Thank you! 💌 Your card is paid for. Download it now using the button below. You can download it 3 times.'
    : type === 'gifttree' ? 'Thank you! 🎄 Your gift is on the Gift Tree. Watch the tags fill up.'
    : type === 'booking' ? 'Deposit paid! 🧡 Your booking request is in. They\'ll confirm with you by email or phone.'
    : 'Thank you! 🎉 Your gift is in the Community Fund.'
  async function share() {
    const data = { title: 'Us In It', text: 'Local businesses pay people on our streets to share their messages. Check out Us In It.', url: window.location.origin }
    try { if (navigator.share) await navigator.share(data); else await navigator.clipboard.writeText(data.url) } catch { /* ignore */ }
  }
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="h1">{title}</h1>
      {type === 'tip' && amt > 0 && hc > 0 && (
        <div className="card mt-6 space-y-2 text-left">
          <p className="text-lg"><b>{money(hc)}</b> went straight to {name || 'them'}.</p>
          {scans > 0 && (
            <p className="text-lg">Your other <b>{money(fundShare)}</b> goes to our Community Fund. It pays <b>other holders</b> around the city for their scans, enough to help <b>up to {scans} more {scans === 1 ? 'person' : 'people'}</b> holding a code.</p>
          )}
        </div>
      )}
      {type === 'card' && p.get('sid') && <Link to={`/card/${p.get('sid')}`} className="btn mt-4 inline-block">Download your card</Link>}
      <p className="muted mt-3">A receipt is on its way to your email.</p>
      <Link to="/fund" className="mt-2 inline-block text-sm font-bold underline">Where does my money go? See the Community Fund →</Link>
      {['tip', 'gift', 'supporter', 'gifttree'].includes(type) && p.get('sid') && <ImInClaim kind="give" sid={p.get('sid')} />}
      <StayUpdated source={`thanks_${type || 'gift'}`} holderCode={p.get('code')} className="mt-6" />
      <button className="btn-orange mt-6 w-full" onClick={share}>Share Us In It</button>
      {type === 'gifttree' && <Link to="/gifttree" className="btn-outline mt-3 w-full">See the Gift Tree</Link>}
      <Link to="/" className="btn-outline mt-3 w-full">Back to home</Link>
    </div>
  )
}
