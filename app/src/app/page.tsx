import Link from "next/link";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <div className="text-xl font-bold tracking-tight">
          Vouchard<span className="text-emerald-400">.</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/login" className="text-slate-300 hover:text-white">
            Sign in
          </Link>
          <Link
            href="/login"
            className="rounded-md bg-emerald-500 px-4 py-2 font-medium text-slate-950 hover:bg-emerald-400"
          >
            Start free
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-16">
        <div className="max-w-2xl">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Knowledge Observability for dbt
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            AI wrote your dbt docs. Vouchard makes them true.
          </h1>
          <p className="mt-5 text-lg text-slate-300">
            Turn every <code>schema.yml</code> description into an owned, dated, verified claim —
            and flag it the moment the SQL or definition under it changes.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/login"
              className="rounded-md bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Start free
            </Link>
            <Link
              href="/dashboard"
              className="rounded-md border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-900"
            >
              Open dashboard
            </Link>
          </div>
        </div>

        <div className="mt-14 rounded-lg border border-slate-800 bg-slate-900 p-5 font-mono text-xs text-slate-300 shadow-xl">
          <div className="mb-3 flex gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
          </div>
          <pre className="overflow-x-auto leading-relaxed">{`$ pip install vouchard
$ vow ingest --from models/marts/fct_orders.yml --out claims/
  wrote    claims/fct_orders-days_since_order.claim.yaml  (approval=draft)

$ vow drift --before .vow/baseline.json --after target/manifest.json
  C-1042   numeric             fct_orders days: 90 → 60     CRITICAL
  C-1044   definition_changed  fct_orders days_since_order  HIGH
  1 cosmetic ignored · 2 claims need verification`}</pre>
        </div>
      </main>
    </div>
  );
}
