import { CoverageResponse } from "@/types";

export function CoveragePanel({ coverage }: { coverage: CoverageResponse | null }) {
  if (!coverage) return null;
  return (
    <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4">
      <div>
        <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
          Verified Coverage
        </div>
        <div className="mt-1 text-2xl font-bold text-slate-900">{coverage.coveragePct}%</div>
        <div className="text-xs text-slate-500">
          {coverage.verified} of {coverage.total} claims vouched
        </div>
      </div>
      <div>
        <div className="text-xs font-medium uppercase tracking-wider text-slate-500">Verified</div>
        <div className="mt-1 text-2xl font-bold text-emerald-600">{coverage.verified}</div>
      </div>
      <div>
        <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
          Needs Review (Stale)
        </div>
        <div className="mt-1 text-2xl font-bold text-amber-600">{coverage.stale}</div>
      </div>
      <div>
        <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
          Drafts Pending
        </div>
        <div className="mt-1 text-2xl font-bold text-purple-600">{coverage.drafts}</div>
      </div>
    </div>
  );
}
