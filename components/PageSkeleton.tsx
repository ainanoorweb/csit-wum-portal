// Shown the moment a tab is clicked, while the page's data loads (each area's loading.tsx).
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="skeleton-page">
      <span className="sr-only">Loading…</span>
      <div className="mb-8">
        <div className="skel h-6 w-32 rounded-full" />
        <div className="skel mt-3 h-14 w-full max-w-md rounded-2xl" />
        <div className="skel mt-3 h-4 w-full max-w-lg rounded-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card grid gap-3">
            <div className="skel h-4 w-24 rounded-full" />
            <div className="skel h-9 w-20 rounded-xl" />
          </div>
        ))}
      </div>
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="card grid gap-4">
            <div className="skel h-5 w-40 rounded-full" />
            {[0, 1, 2].map((j) => <div key={j} className="skel h-4 rounded-full" style={{ width: `${90 - j * 15}%` }} />)}
          </div>
        ))}
      </div>
    </div>
  );
}
