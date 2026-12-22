import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div><p className="font-display text-7xl">404</p><p className="mt-2 text-muted">This page doesn&apos;t exist.</p>
      <Link href="/" className="btn-primary mt-6">Go to my dashboard</Link></div>
    </main>
  );
}
