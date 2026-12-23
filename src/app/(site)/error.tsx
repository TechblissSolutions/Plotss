"use client";

import Link from "next/link";

export default function SiteError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="flex min-h-[60svh] flex-col items-center justify-center gap-6 px-4 text-center">
      <h1 className="font-serif-headline text-3xl font-bold text-graphite">Page failed to load</h1>
      <p className="max-w-sm text-sm text-stone">
        There was a problem loading this page. Please try again or return to the homepage.
      </p>
      {error.digest && (
        <p className="font-tabular text-xs text-stone opacity-60">Ref: {error.digest}</p>
      )}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={retry}
          className="market-primary"
        >
          Try again
        </button>
        <Link
          href="/"
          className="market-secondary"
        >
          Back to homepage
        </Link>
      </div>
    </main>
  );
}
