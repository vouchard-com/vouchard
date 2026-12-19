"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClaimDTO } from "@/types";

export default function DraftsPage() {
  const [drafts, setDrafts] = useState<ClaimDTO[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [ownerOverride, setOwnerOverride] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDrafts() {
    setLoading(true);
    const res = await fetch("/api/claims/drafts");
    if (res.ok) {
      setDrafts(await res.json());
    }
    setLoading(false);
  }

  useEffect(() => {
    loadDrafts();
  }, []);

  async function approveIds(ids: string[]) {
    setError("");
    const res = await fetch("/api/claims/bulk-approve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        claimIds: ids,
        ...(ownerOverride.trim() ? { ownerEmail: ownerOverride.trim() } : {}),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.message || "Failed to approve drafts");
      return;
    }
    setSelected(new Set());
    await loadDrafts();
  }

  async function rejectIds(ids: string[]) {
    await fetch("/api/claims/bulk-reject", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ claimIds: ids }),
    });
    setSelected(new Set());
    await loadDrafts();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {drafts.length} draft claims await approval
          </h1>
          <p className="text-sm text-slate-500">
            Approving a draft means a human vouches for it and puts it under drift monitoring.
          </p>
        </div>
        <Link
          href="/upload"
          className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Import more from schema.yml
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {drafts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-3">
            <input
              type="text"
              placeholder="Owner email override (optional)"
              value={ownerOverride}
              onChange={(e) => setOwnerOverride(e.target.value)}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => approveIds(selected.size > 0 ? Array.from(selected) : drafts.map((d) => d.id))}
              className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              {selected.size > 0 ? `Approve selected (${selected.size})` : "Approve all"}
            </button>
            {selected.size > 0 && (
              <button
                onClick={() => rejectIds(Array.from(selected))}
                className="rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                Reject selected
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading drafts...
        </div>
      ) : drafts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm text-slate-600">
            No drafts pending. Upload a <code>schema.yml</code> to import descriptions.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {drafts.map((d) => (
            <div key={d.id} className="flex items-start justify-between gap-4 p-4 hover:bg-slate-50">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={selected.has(d.id)}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.target.checked) next.add(d.id);
                    else next.delete(d.id);
                    setSelected(next);
                  }}
                />
                <div>
                  <div className="font-medium text-slate-900">{d.statement}</div>
                  <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                    {d.sourceLocator && <span>Locator: {d.sourceLocator}</span>}
                    <span>Domain: {d.domain}</span>
                    <span>Owner: {d.ownerEmail || "workspace default"}</span>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => approveIds([d.id])}
                  className="rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Approve
                </button>
                <button
                  onClick={() => rejectIds([d.id])}
                  className="rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
