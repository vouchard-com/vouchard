"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ImportCsvPage() {
  const router = useRouter();
  const [csv, setCsv] = useState(
    "statement,domain,owner_email,slo_days\nActive customer = placed order in last 90 days,customer,alice@company.com,30"
  );
  const [preview, setPreview] = useState<
    { row: number; statement: string; domain: string; ownerEmail: string; sloDays: number }[]
  >([]);
  const [errors, setErrors] = useState<{ row: number; message: string }[]>([]);
  const [msg, setMsg] = useState("");

  async function handlePreview() {
    setMsg("");
    const res = await fetch("/api/claims/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ csv, commit: false }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.message || "Preview failed");
      return;
    }
    setPreview(data.preview || []);
    setErrors(data.errors || []);
  }

  async function handleCommit() {
    const res = await fetch("/api/claims/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ csv, commit: true }),
    });
    const data = await res.json();
    if (res.ok) {
      setMsg(`Imported ${data.created} claims.`);
      setTimeout(() => router.push("/dashboard"), 800);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Bulk CSV Import</h1>
        <p className="text-sm text-slate-500">
          Paste CSV with columns: <code>statement,domain,owner_email,slo_days</code>.
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <textarea
          rows={6}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          className="w-full rounded-md border border-slate-300 p-3 font-mono text-xs"
        />
        <div className="flex gap-3">
          <button
            onClick={handlePreview}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Preview
          </button>
          {preview.length > 0 && (
            <button
              onClick={handleCommit}
              className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Commit {preview.length} claims
            </button>
          )}
        </div>

        {msg && <p className="text-sm font-medium text-emerald-700">{msg}</p>}

        {errors.length > 0 && (
          <div className="rounded bg-red-50 p-3 text-xs text-red-700">
            {errors.map((e) => (
              <div key={e.row}>
                Row {e.row}: {e.message}
              </div>
            ))}
          </div>
        )}

        {preview.length > 0 && (
          <div className="divide-y divide-slate-100 rounded border border-slate-200 text-xs">
            {preview.map((p) => (
              <div key={p.row} className="flex justify-between p-2.5">
                <span className="font-medium">{p.statement}</span>
                <span className="text-slate-500">
                  {p.domain} · {p.ownerEmail}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
