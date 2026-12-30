import { Link } from 'react-router-dom'

// usinit.com/how — the plain, short version of how Us In It works
const STEPS = [
  'Local businesses pay to put their ads on Us In It.',
  'A holder gets a free QR code. Each scan of it shows one of those ads.',
  'The holder shows the code where people walk by.',
  'A local scans it with their phone camera and sees the business\'s ad. It\'s free for the local.',
  'Every real scan pays the holder for sharing the ad.',
  'The holder watches their balance grow in their account.',
  'Get paid your way. Send your money to any Cash App or Venmo account you choose, or to a bank account or debit card.',
]

export default function HowItWorks() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div className="rounded-3xl bg-ink p-6 text-white">
        <p className="font-bold text-orange">[ Us In It ]</p>
        <h1 className="mt-2 text-4xl font-black">How it works</h1>
        <p className="mt-3 text-lg text-neutral-300">Us In It pays people to share local ads.</p>
      </div>

      <section className="card space-y-4">
        <ol className="space-y-4">
          {STEPS.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange font-black text-ink">{i + 1}</span>
              <span className="pt-1 text-lg">{s}</span>
            </li>
          ))}
        </ol>
        <Link to="/holder" className="btn-orange block w-full py-3 text-center text-lg">Become a holder</Link>
      </section>
    </div>
  )
}
