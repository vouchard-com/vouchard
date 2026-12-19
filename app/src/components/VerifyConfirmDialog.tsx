"use client";

import { ConflictDTO } from "@/types";

export function VerifyConfirmDialog({
  conflict,
  statement,
  onResolve,
  onClose,
}: {
  conflict: ConflictDTO;
  statement: string;
  onResolve: (resolution: "accepted_claim" | "accepted_artifact") => void;
  onClose: () => void;
}) {
  const ev = conflict.evidence as {
    claimValue?: number;
    artifactValue?: number;
    column?: string;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <h3 className="text-base font-semibold text-slate-900">Open Conflict Detected</h3>
        <p className="mt-2 text-sm text-slate-600">
          This claim says <strong>{String(ev.claimValue ?? "?")}</strong>, while the dbt model
          says <strong>{String(ev.artifactValue ?? "?")}</strong>
          {ev.column ? ` (${ev.column})` : ""}.
        </p>
        <p className="mt-2 rounded bg-slate-50 p-2.5 text-xs text-slate-700">{statement}</p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            onClick={() => onResolve("accepted_claim")}
            className="w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Keep claim as &quot;{String(ev.claimValue ?? "written")}&quot;
          </button>
          {ev.artifactValue != null && (
            <button
              onClick={() => onResolve("accepted_artifact")}
              className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Update claim to &quot;{String(ev.artifactValue)}&quot; &amp; verify
            </button>
          )}
          <button
            onClick={onClose}
            className="w-full rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
