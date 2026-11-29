import { Link } from 'react-router-dom'
import InstallApp, { isInstalled } from '../components/InstallApp'

// usinit.com/app: how to put Us In It on your home screen. For everyone, logged in or not.
export default function GetApp() {
  const have = isInstalled()
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10">
      <h1 className="h1">Get the Us In It app</h1>
      <p className="muted">No App Store needed. Add Us In It to your home screen and it opens like an app, full screen, in one tap.</p>
      {have
        ? <div className="card"><p className="font-extrabold">You already have it 🎉</p><p className="muted mt-1 text-sm">You're using the Us In It app right now.</p></div>
        : <InstallApp force title="Add it in a few taps" text="Works on iPhone and Android." />}
      <Link to="/" className="btn-outline w-full">Back to home</Link>
    </div>
  )
}
