import { AppBar } from './InstallApp'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { homeFor, supabase, useSession } from '../lib/supabase'
import { captureRef } from '../lib/ref'

export function Logo({ className = 'h-9', variant = 'black' }) {
  const src = variant === 'white' ? '/logo-on-white.svg' : variant === 'orange' ? '/logo-on-orange.svg' : '/logo-on-black.svg'
  return <img src={src} alt="Us In It" className={className} />
}

function ThemeToggle({ wide }) {
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'))
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try { localStorage.setItem('theme', dark ? 'dark' : 'light') } catch { /* ignore */ }
  }, [dark])
  return (
    <button type="button" onClick={() => setDark(!dark)} className={wide ? 'block w-full rounded-lg px-3 py-2 text-left font-bold text-neutral-300 hover:bg-neutral-800' : 'rounded-lg px-2 py-1 text-sm text-neutral-300 hover:text-white'} aria-label="Switch light or dark mode">
      {wide ? (dark ? 'Light mode' : 'Dark mode') : (dark ? 'Light' : 'Dark')}
    </button>
  )
}

function ConfirmedBanner({ session }) {
  const loc = useLocation()
  const nav = useNavigate()
  const confirmed = new URLSearchParams(loc.search).get('confirmed') === '1'
  if (!confirmed || !session) return null
  return (
    <div className="bg-orange text-ink">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 font-bold">
        <span>Your email is confirmed. Welcome to Us In It!</span>
        <button onClick={() => nav(loc.pathname, { replace: true })} className="rounded-lg px-2 underline" aria-label="Close message">Close</button>
      </div>
    </div>
  )
}

// Desktop "More" menu: the things returning visitors look for.
function MoreMenu({ session }) {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => { setOpen(false) }, [loc.pathname])
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!e.target.closest?.('[data-more]')) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('click', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc) }
  }, [open])
  const item = ({ isActive }) => `block rounded-lg px-3 py-2 font-bold ${isActive ? 'bg-orange text-ink' : 'text-white hover:bg-neutral-800'}`
  return (
    <div className="relative" data-more>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="true" className="rounded-lg px-3 py-2 font-bold text-white hover:text-orange">
        More ☰
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-56 space-y-1 rounded-xl border border-neutral-800 bg-ink p-2 shadow-xl">
          <NavLink to="/how" className={item}>How it works</NavLink>
          <NavLink to="/fund" className={item}>Fund</NavLink>
          <NavLink to="/tonight" className={item}>Tonight 🌙</NavLink>
          <NavLink to="/give" className={item}>Give $3</NavLink>
          <NavLink to="/directory" className={item}>Directory</NavLink>
          <NavLink to="/ambassadors" className={item}>Ambassadors</NavLink>
          <NavLink to="/news" className={item}>News</NavLink>
          <NavLink to="/contact" className={item}>Contact</NavLink>
          <NavLink to="/app" className={item}>Get the app</NavLink>
          <div className="border-t border-neutral-800 pt-1"><ThemeToggle wide /></div>
          {session && <button type="button" onClick={() => supabase.auth.signOut()} className="block w-full rounded-lg px-3 py-2 text-left font-bold text-neutral-300 hover:bg-neutral-800">Log out</button>}
        </div>
      )}
    </div>
  )
}

export default function Layout() {
  const session = useSession()
  const navTo = useNavigate()
  const where = useLocation()
  useEffect(() => { captureRef(where.search) }, [where.search])
  // After logging out, go to the home page.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') navTo('/', { replace: true }) })
    return () => data.subscription.unsubscribe()
  }, []) // eslint-disable-line
  // Hide the tab that just leads to the person's own page (Holders for holders, Advertise for businesses).
  const [home, setHome] = useState(null)
  useEffect(() => { if (!session) { setHome(null); return } homeFor(session.user).then(setHome).catch(() => setHome(null)) }, [session?.user?.id]) // eslint-disable-line
  const [open, setOpen] = useState(false)
  const link = ({ isActive }) => `block rounded-lg px-3 py-2 font-bold ${isActive ? 'bg-orange text-ink' : 'text-white hover:text-orange'}`
  return (
    <div className="flex min-h-screen flex-col">
      <AppBar path={where.pathname} />
      <header className="no-print sticky top-0 z-40 bg-ink">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/" aria-label="Us In It home, beta" className="flex items-center gap-2"><Logo className="h-9 sm:h-10" /><span className="rounded-md bg-orange px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-ink">Beta</span></Link>
          <nav className="hidden items-center gap-1 whitespace-nowrap md:flex">
            <NavLink to="/support" className={link}>Support</NavLink>
            <NavLink to="/gifttree" className={link}>Gift Tree 🎄</NavLink>
            {home !== '/holder' && <NavLink to="/holder" className={link}>Holders</NavLink>}
            {home !== '/advertise' && <NavLink to="/advertise" className={link}>Advertise</NavLink>}
            <MoreMenu session={session} />
            {session && <NavLink to="/account" className="ml-1 rounded-lg bg-orange px-3 py-2 font-bold text-ink">{home === '/advertise' ? 'My business' : 'My account'}</NavLink>}
            {session === null && <Link to="/login" className="ml-1 rounded-lg bg-orange px-3 py-2 font-bold text-ink">Log in</Link>}
          </nav>
          <button className="rounded-lg px-3 py-2 font-bold text-white md:hidden" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? 'Close' : 'Menu'}
          </button>
        </div>
        {open && (
          <nav className="border-t border-neutral-800 px-4 pb-4 md:hidden" onClick={() => setOpen(false)}>
            <NavLink to="/support" className={link}>Support the launch</NavLink>
            {home !== '/advertise' && <NavLink to="/advertise" className={link}>Advertise with us</NavLink>}
            {home !== '/holder' && <NavLink to="/holder" className={link}>Holders: sign up or log in</NavLink>}
            <NavLink to="/how" className={link}>How it works</NavLink>
            <NavLink to="/fund" className={link}>Fund</NavLink>
            <NavLink to="/tonight" className={link}>Tonight 🌙</NavLink>
            <NavLink to="/give" className={link}>Give $3</NavLink>
            <NavLink to="/directory" className={link}>Holder directory</NavLink>
            <NavLink to="/ambassadors" className={link}>Ambassadors</NavLink>
            <NavLink to="/gifttree" className={link}>Gift Tree 🎄</NavLink>
            <NavLink to="/news" className={link}>News and thoughts</NavLink>
            <NavLink to="/contact" className={link}>Contact us</NavLink>
            <NavLink to="/app" className={link}>Get the app</NavLink>
            {session && <NavLink to="/account" className={link}>{home === '/advertise' ? 'My business' : 'My account'}</NavLink>}
            {session && <button onClick={() => supabase.auth.signOut()} className="block px-3 py-2 font-bold text-neutral-300">Log out</button>}
            {session === null && <NavLink to="/login" className={link}>Log in or sign up</NavLink>}
            <ThemeToggle />
          </nav>
        )}
      </header>
      <main className="flex-1"><ConfirmedBanner session={session} /><Outlet /></main>
      <footer className="no-print bg-ink text-neutral-400">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div>© {new Date().getFullYear()} Us In It · A Many Ways Up LLC project · Minneapolis</div>
          <div className="flex flex-wrap gap-4">
            <Link to="/how" className="hover:text-white">How it works</Link>
            <Link to="/about" className="hover:text-white">About Us</Link>
            <Link to="/ambassadors" className="hover:text-white">Ambassadors</Link>
            <Link to="/contact" className="hover:text-white">Contact</Link>
            <Link to="/app" className="hover:text-white">Get the app</Link>
            <Link to="/terms" className="hover:text-white">Terms</Link>
            <Link to="/privacy" className="hover:text-white">Privacy</Link>
            <Link to="/holder-agreement" className="hover:text-white">Holder Agreement</Link>
            <Link to="/advertiser-agreement" className="hover:text-white">Advertiser Agreement</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16" role="status">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-neutral-300 border-t-orange" />
      <span className="muted text-sm">{label}</span>
    </div>
  )
}

export function Notice({ kind = 'info', children }) {
  const cls = kind === 'error' ? 'border-red-300 bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200'
    : kind === 'ok' ? 'border-green-300 bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200'
    : kind === 'note' ? 'border-blue-300 bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100'
    : 'border-orange/40 bg-orange/10 text-ink dark:text-white'
  return <div className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>{children}</div>
}
