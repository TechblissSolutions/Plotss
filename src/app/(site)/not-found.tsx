import Link from 'next/link';

export default function NotFound() {
  return <main className="container-site flex min-h-[50svh] max-w-2xl flex-col justify-center gap-3 py-10">
    <h1 className="market-heading">Page unavailable</h1>
    <p className="text-stone">The address may have changed or the listing may no longer be open. Browse the current listings to continue.</p>
    <div className="flex flex-wrap gap-2">
      <Link href="/search" className="market-primary">Browse listings</Link>
      <Link href="/" className="market-secondary">Back to home</Link>
    </div>
  </main>;
}
