import Link from "next/link";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0b0d10] text-slate-100">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <Link href="/" aria-label="Home" className="inline-flex items-center">
          <img src="/logo.png" alt="Logo" width={38} height={38} className="block object-contain" />
        </Link>
        <div className="flex items-center gap-4 text-sm">
          <a
            href="https://github.com/vouchard-com/vouchard"
            target="_blank"
            rel="noreferrer"
            className="text-slate-300 hover:text-white"
          >
            GitHub
          </a>
          <Link href="/login" className="text-slate-300 hover:text-white">
            Sign in
          </Link>
          <Link
            href="/login"
            className="rounded-md bg-[#0ea56e] px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Open App
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-16">
        <div className="max-w-2xl">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-[#0ea56e]">
            Knowledge Observability for dbt
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            AI wrote your dbt docs. Make sure they&apos;re still true.
          </h1>
          <p className="mt-5 text-lg text-slate-400">
            Turn every <code>schema.yml</code> description into an owned, dated, verified claim —
            and flag it the moment the SQL or definition under it changes.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/login"
              className="rounded-md bg-[#0ea56e] px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Get Started
            </Link>
            <Link
              href="/dashboard"
              className="rounded-md border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-900"
            >
              Open dashboard
            </Link>
          </div>
        </div>

        <div className="mt-14 rounded-xl border border-slate-800 bg-[#12161b] p-5 font-mono text-xs text-slate-300 shadow-2xl">
          <div className="mb-3 flex gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
          </div>
          <pre className="overflow-x-auto leading-relaxed">{`$ vow ingest --from models/marts/fct_orders.yml --out claims/
  wrote    claims/fct_orders-days_since_order.claim.yaml  (approval=draft)

$ vow drift --before .vow/baseline.json --after target/manifest.json
  C-1042   numeric             fct_orders days: 90 → 60     CRITICAL
  C-1044   definition_changed  fct_orders days_since_order  HIGH
  1 cosmetic ignored · 2 claims need verification`}</pre>
        </div>

        <div className="mt-8 overflow-hidden rounded-xl border border-slate-800 bg-[#12161b] shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs text-slate-400">
            <span>Dashboard walkthrough · connect → approve → drift → verify</span>
          </div>
          <video
            src="/demo.mp4"
            controls
            autoPlay
            loop
            muted
            playsInline
            className="block w-full bg-[#0b0d10]"
          />
        </div>
      </main>
    </div>
  );
}
