import { Link } from 'react-router-dom'

// Public page for nonprofits: /partners
const Step = ({ n, title, children }) => (
  <div className="card flex gap-4">
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange text-lg font-black text-ink">{n}</div>
    <div><p className="text-lg font-extrabold">{title}</p><div className="mt-1 space-y-1">{children}</div></div>
  </div>
)

export default function Partners() {
  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <div>
        <p className="font-bold uppercase tracking-wide text-orange">For nonprofits</p>
        <h1 className="h1 mt-1">Help the people you serve earn, and earn with them</h1>
        <p className="mt-3 text-lg">Hand out Us In It codes to people you serve who are unsheltered or rebuilding. Every time someone scans their code, they get paid. Your nonprofit gets a share too, plus free ads.</p>
      </div>

      <Step n="1" title="Sign up as a partner">
        <p>Fill out a short form. We approve you, usually within a day.</p>
      </Step>
      <Step n="2" title="Make and hand out codes">
        <p>Print up to 30 starter codes at a time. When one gets claimed, make another.</p>
        <p>Someone lost their card? Give them a new code. Their account and money stay the same.</p>
      </Step>
      <Step n="3" title="They get paid for every scan">
        <p>On a 50¢ scan, the holder gets 40¢.</p>
      </Step>
      <Step n="4" title="You get a share">
        <p>Half of Us In It's share on every paid scan of your holders goes to you. On a 50¢ scan, that's 5¢.</p>
        <p>Your share lasts 1 year for each holder you sign up. We pay it after we get your W-9.</p>
      </Step>

      <div className="card space-y-3">
        <h2 className="h2">Your free ad</h2>
        <p>Ask for volunteers, donations or invite people to an event. Your ad shows on the scan page.</p>
        <table className="w-full text-left">
          <tbody>
            <tr className="border-b border-neutral-200 dark:border-neutral-700"><td className="py-2 font-bold">Every month</td><td className="py-2">20 free views</td></tr>
            <tr className="border-b border-neutral-200 dark:border-neutral-700"><td className="py-2 font-bold">Bonus</td><td className="py-2">+2 views for each of your holders with 25 or more paid scans that month</td></tr>
            <tr><td className="py-2 font-bold">Most per month</td><td className="py-2">60 free views</td></tr>
          </tbody>
        </table>
        <p className="text-sm">Example: 10 of your holders get 25 paid scans this month. You get 20 + 20 = 40 free views.</p>
        <p className="muted text-sm">Views reset on the 1st. Unused views don't carry over. Free ads are paid for by the Community Fund, which also pays holders, so they pause if the fund runs low.</p>
      </div>

      <div className="card space-y-2">
        <h2 className="h2">Your partner page gives you</h2>
        <p>✅ Each holder's scans this week and in total</p>
        <p>✅ Codes you can make, print and shut off</p>
        <p>✅ Your share, what's been paid, and what's waiting</p>
        <p>✅ Staff logins, and you pick what each person can do</p>
        <p>✅ A grant report by month you can print or save as a PDF</p>
        <p>✅ Email alerts when a code is claimed, plus a Monday summary</p>
      </div>

      <div className="card space-y-2">
        <h2 className="h2">Partner rules</h2>
        <p>Never ask holders for their payment info.</p>
        <p>Never share where a holder stands or sleeps.</p>
      </div>

      <Link to="/partner" className="btn-orange block w-full py-4 text-center text-lg">Become a partner</Link>
      <p className="muted text-center text-sm">Questions? Email team@usinit.com</p>
    </div>
  )
}
