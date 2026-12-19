"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClaimDTO, ConflictDTO, CoverageResponse } from "@/types";
import { CoveragePanel } from "@/components/CoveragePanel";
import { StatusBadge } from "@/components/StatusBadge";
import { ConflictBadge } from "@/components/ConflictBadge";
import { VerifyConfirmDialog } from "@/components/VerifyConfirmDialog";
import { daysSince, formatDriftReason } from "@/lib/format";

export default function DashboardPage() {
  const [claims, setClaims] = useState<ClaimDTO[]>([]);
  const [coverage, setCoverage] = useState<CoverageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [domainFilter, setDomainFilter] = useState("");
  const [conflictOnly, setConflictOnly] = useState(false);
  const [orphanOnly, setOrphanOnly] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState("");
  const [pendingConflict, setPendingConflict] = useState<{
    claim: ClaimDTO;
    conflict: ConflictDTO;
  } | null>(null);

  async function loadData() {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (domainFilter) params.set("domain", domainFilter);
    if (conflictOnly) params.set("conflict", "true");
    if (orphanOnly) params.set("orphan", "true");

    const [claimsRes, covRes] = await Promise.all([
      fetch(`/api/claims?${params.toString()}`),
      fetch("/api/workspace/coverage"),
    ]);
    if (claimsRes.ok) setClaims(await claimsRes.json());
    if (covRes.ok) setCoverage(await covRes.json());
    setLoading(false);
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, domainFilter, conflictOnly, orphanOnly]);

  async function handleVerify(claim: ClaimDTO, resolution?: "accepted_claim" | "accepted_artifact") {
    const res = await fetch(`/api/claims/${claim.id}/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(resolution ? { resolution } : {}),
    });
    if (res.status === 409) {
      const data = await res.json();
      setPendingConflict({ claim, conflict: data.conflict });
      return;
    }
    if (res.ok) {
      setToast(`Verified. Next review in ${claim.sloDays} days.`);
      setTimeout(() => setToast(""), 3500);
      setPendingConflict(null);
      await loadData();
    }
  }

  async function handleBulkVerify() {
    const res = await fetch("/api/claims/bulk-verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ claimIds: Array.from(selected) }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast(data.message || "Bulk verify failed");
    } else {
      setToast(`Verified ${data.verified} claims.`);
      setSelected(new Set());
      await loadData();
    }
    setTimeout(() => setToast(""), 3500);
  }

  async function handleInitSample() {
    await fetch("/api/workspace/init-sample", { method: "POST" });
    await loadData();
  }

  async function handleDemoDrift() {
    const target = claims.find((c) => c.status === "fresh");
    if (!target) return;
    await fetch(`/api/claims/${target.id}/demo-drift`, { method: "POST" });
    await loadData();
  }

  const hasStale = claims.some((c) => c.status === "stale" || c.status === "expired");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Claims Dashboard</h1>
          <p className="text-sm text-slate-500">
            Owned, dated, verified claims backed by your dbt models.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {coverage && coverage.drafts > 0 && (
            <Link
              href="/drafts"
              className="rounded-md border border-purple-300 bg-purple-50 px-3.5 py-2 text-sm font-medium text-purple-700 hover:bg-purple-100"
            >
              Review {coverage.drafts} drafts
            </Link>
          )}
          <Link
            href="/upload"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Upload schema.yml / manifest
          </Link>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {toast}
        </div>
      )}

      <CoveragePanel coverage={coverage} />

      {claims.length > 0 && !hasStale && (
        <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>No open drifts right now. Want to see how Vouchard flags a change?</span>
          <button
            onClick={handleDemoDrift}
            className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Run demo drift
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded border border-slate-300 px-2.5 py-1.5 text-sm"
        >
          <option value="">All statuses</option>
          <option value="stale">Stale</option>
          <option value="expired">Expired</option>
          <option value="fresh">Fresh</option>
          <option value="retired">Retired</option>
        </select>

        <input
          type="text"
          placeholder="Filter domain..."
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="rounded border border-slate-300 px-2.5 py-1.5 text-sm"
        />

        <label className="flex items-center gap-1.5 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={conflictOnly}
            onChange={(e) => setConflictOnly(e.target.checked)}
          />
          Has open conflict
        </label>

        <label className="flex items-center gap-1.5 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={orphanOnly}
            onChange={(e) => setOrphanOnly(e.target.checked)}
          />
          No dependency
        </label>
      </div>

      {selected.size > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm">
          <span className="font-medium text-blue-900">{selected.size} claims selected</span>
          <button
            onClick={handleBulkVerify}
            className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Verify selected
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading claims...
        </div>
      ) : claims.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Get started in 3 steps</h2>
          <p className="mt-1 text-sm text-slate-500">
            Load your dbt project into Postgres, vouch for AI-written descriptions, and track SQL drift.
          </p>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Link
              href="/upload"
              className="rounded-lg border border-slate-200 p-4 hover:border-slate-300 hover:bg-slate-50"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-600">Step 1</div>
              <div className="mt-1 font-semibold text-slate-900">Upload schema.yml</div>
              <p className="mt-1 text-xs text-slate-500">
                Import model &amp; column descriptions as draft claims.
              </p>
            </Link>
            <Link
              href="/drafts"
              className="rounded-lg border border-slate-200 p-4 hover:border-slate-300 hover:bg-slate-50"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-600">Step 2</div>
              <div className="mt-1 font-semibold text-slate-900">Approve drafts</div>
              <p className="mt-1 text-xs text-slate-500">
                Vouch for descriptions and assign owners &amp; SLOs.
              </p>
            </Link>
            <Link
              href="/upload"
              className="rounded-lg border border-slate-200 p-4 hover:border-slate-300 hover:bg-slate-50"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-600">Step 3</div>
              <div className="mt-1 font-semibold text-slate-900">Upload manifest.json</div>
              <p className="mt-1 text-xs text-slate-500">
                Link dbt models and flag numeric or definition drift.
              </p>
            </Link>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
            <Link
              href="/upload"
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Upload dbt files
            </Link>
            <button
              onClick={handleInitSample}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Or load sample workspace (12 claims)
            </button>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selected.size === claims.length && claims.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) setSelected(new Set(claims.map((c) => c.id)));
                      else setSelected(new Set());
                    }}
                  />
                </th>
                <th className="px-4 py-3">Claim</th>
                <th className="px-4 py-3">Domain</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Age</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {claims.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selected.has(c.id)}
                      onChange={(e) => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(c.id);
                        else next.delete(c.id);
                        setSelected(next);
                      }}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/claims/${c.id}`}
                      className="font-medium text-slate-900 hover:text-blue-600"
                    >
                      {c.statement.length > 80 ? `${c.statement.slice(0, 80)}...` : c.statement}
                    </Link>
                    {c.staleReason && (
                      <div className="mt-0.5 text-xs text-amber-700">
                        {formatDriftReason(c.staleReason, c.staleDetail)}
                      </div>
                    )}
                    {(!c.dependencies || c.dependencies.length === 0) && (
                      <div className="mt-0.5 text-xs text-slate-400">
                        No dependency linked — drift cannot fire
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                      {c.domain}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{c.ownerEmail}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={c.status} />
                      <ConflictBadge conflicts={c.conflicts} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {daysSince(c.lastVerifiedAt || c.createdAt)}d
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleVerify(c)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Verify
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pendingConflict && (
        <VerifyConfirmDialog
          conflict={pendingConflict.conflict}
          statement={pendingConflict.claim.statement}
          onResolve={(res) => handleVerify(pendingConflict.claim, res)}
          onClose={() => setPendingConflict(null)}
        />
      )}
    </div>
  );
}
