export default function MarketLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" role="status">
      <span className="sr-only">Loading page</span>
      <span aria-hidden="true" className="h-8 w-8 motion-safe:animate-spin rounded-full border-2 border-line border-t-clay" />
    </div>
  );
}
