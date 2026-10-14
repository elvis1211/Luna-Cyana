import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="grid min-h-screen place-items-center bg-neutral-900 p-6 text-center">
      <div className="flex flex-col items-center gap-4">
        <h1 className="font-display text-6xl text-amber-300">404</h1>
        <p className="text-stone-300">This page could not be found.</p>
        <Link to="/" className="text-xs font-semibold uppercase tracking-wide text-amber-300 underline">Back to home</Link>
      </div>
    </div>
  )
}
