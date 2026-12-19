"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ClaimDTO, ConflictDTO } from "@/types";
import { StatusBadge } from "@/components/StatusBadge";
import { ConflictBadge } from "@/components/ConflictBadge";
import { VerifyConfirmDialog } from "@/components/VerifyConfirmDialog";
import { formatDriftReason } from "@/lib/format";

interface ClaimDetail extends ClaimDTO {
  verifications?: { id: string; actorEmail: string; action: string; note?: string; createdAt: string }[];
}

export default function ClaimDetailPage() {
  const params = useParams<{ id: string }>();
  const [claim, setClaim] = useState<ClaimDetail | null>(null);
  const [artifacts, setArtifacts] = useState<{ id: string; externalId: string; name: string }[]>([]);
  const [searchQ, setSearchQ] = useState("");
  const [pendingConflict, setPendingConflict] = useState<ConflictDTO | null>(null);

  async function loadClaim() {
    const res = await fetch(`/api/claims/${params.id}`);
    if (res.ok) setClaim(await res.json());
  }

  useEffect(() => {
    loadClaim();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  useEffect(() => {
    const t = setTimeout(async () => {
      const res = await fetch(`/api/artifacts?q=${encodeURIComponent(searchQ)}`);
      if (res.ok) setArtifacts(await res.json());
    }, 250);
    return () => clearTimeout(t);
  }, [searchQ]);

  async function handleVerify(resolution?: "accepted_claim" | "accepted_artifact") {
    if (!claim) return;
    const res = await fetch(`/api/claims/${claim.id}/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(resolution ? { resolution } : {}),
    });
    if (res.status === 409) {
      const data = await res.json();
      setPendingConflict(data.conflict);
      return;
    }
    setPendingConflict(null);
    await loadClaim();
  }

  async function addDependency(artifactId: string) {
    if (!claim) return;
    await fetch(`/api/claims/${claim.id}/dependencies`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ artifactId }),
    });
    await loadClaim();
  }

  async function removeDependency(depId: string) {
    if (!claim) return;
    await fetch(`/api/claims/${claim.id}/dependencies/${depId}`, { method: "DELETE" });
    await loadClaim();
  }

  if (!claim) {
    return <div className="text-sm text-slate-500">Loading claim...</div>;
  }

  const openConflicts = (claim.conflicts || []).filter((c) => c.status === "open");

  return (
    <div className="space-y-6">
      <Link href="/dashboard" className="text-sm text-slate-500 hover:text-slate-900">
        ← Back to Dashboard
      </Link>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <StatusBadge status={claim.status} approvalStatus={claim.approvalStatus} />
              <ConflictBadge conflicts={openConflicts} />
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                {claim.domain}
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900">{claim.statement}</h1>
          </div>
          <button
            onClick={() => handleVerify()}
            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Verify
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600 sm:grid-cols-4">
          <div>
            <span className="block text-slate-400">Owner</span>
            {claim.ownerEmail}
          </div>
          <div>
            <span className="block text-slate-400">SLO</span>
            {claim.sloDays} days
          </div>
          <div>
            <span className="block text-slate-400">Last verified</span>
            {claim.lastVerifiedAt ? new Date(claim.lastVerifiedAt).toLocaleDateString() : "Never"}
          </div>
          <div>
            <span className="block text-slate-400">Source</span>
            {claim.sourceLocator || claim.sourceUrl || claim.sourceKind}
          </div>
        </div>
      </div>

      {claim.staleReason && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Drift detected:</strong> {formatDriftReason(claim.staleReason, claim.staleDetail)}
        </div>
      )}

      {openConflicts.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <h2 className="text-sm font-semibold text-red-900">Open Conflicts</h2>
          {openConflicts.map((c) => {
            const ev = c.evidence as { claimValue?: number; artifactValue?: number; column?: string };
            return (
              <div key={c.id} className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm text-red-800">
                <span>
                  Claim says <strong>{String(ev.claimValue)}</strong>, artifact says{" "}
                  <strong>{String(ev.artifactValue)}</strong> ({ev.column || "threshold"})
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleVerify("accepted_claim")}
                    className="rounded bg-slate-900 px-3 py-1 text-xs font-medium text-white"
                  >
                    Keep claim
                  </button>
                  <button
                    onClick={() => handleVerify("accepted_artifact")}
                    className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white"
                  >
                    Update to {String(ev.artifactValue)}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold text-slate-900">Linked dbt Dependencies</h2>
        <div className="mt-3 space-y-2">
          {(claim.dependencies || []).map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-sm"
            >
              <span>
                <code className="text-xs text-blue-700">{d.artifact.externalId}</code> ({d.artifact.type})
              </span>
              <button
                onClick={() => removeDependency(d.id)}
                className="text-xs text-red-600 hover:underline"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <input
            type="text"
            placeholder="Search uploaded dbt models..."
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            className="w-64 rounded border border-slate-300 px-3 py-1.5 text-sm"
          />
          {artifacts.slice(0, 3).map((a) => (
            <button
              key={a.id}
              onClick={() => addDependency(a.id)}
              className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs hover:bg-slate-100"
            >
              + {a.name}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold text-slate-900">Verification History</h2>
        <div className="mt-3 divide-y divide-slate-100 text-xs text-slate-600">
          {(claim.verifications || []).map((v) => (
            <div key={v.id} className="flex items-center justify-between py-2">
              <span>
                <strong>{v.action}</strong> by {v.actorEmail} {v.note ? `— ${v.note}` : ""}
              </span>
              <span className="text-slate-400">{new Date(v.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      {pendingConflict && (
        <VerifyConfirmDialog
          conflict={pendingConflict}
          statement={claim.statement}
          onResolve={(res) => handleVerify(res)}
          onClose={() => setPendingConflict(null)}
        />
      )}
    </div>
  );
}
