"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function NewClaimPage() {
  const router = useRouter();
  const [statement, setStatement] = useState("");
  const [domain, setDomain] = useState("customer");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [sloDays, setSloDays] = useState(30);
  const [sourceUrl, setSourceUrl] = useState("");
  const [duplicates, setDuplicates] = useState<{ claim_id: string; statement: string; similarity: number }[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (statement.trim().length < 8) {
        setDuplicates([]);
        return;
      }
      const res = await fetch(
        `/api/claims/duplicates?statement=${encodeURIComponent(statement.trim())}`
      );
      if (res.ok) setDuplicates(await res.json());
    }, 400);
    return () => clearTimeout(timer);
  }, [statement]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ statement, domain, ownerEmail, sloDays, sourceUrl }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.message || "Could not create claim");
      return;
    }
    router.push(`/claims/${data.id}`);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">New Claim</h1>
        <p className="text-sm text-slate-500">
          Create an owned, testable business definition backed by dbt models.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <div>
          <label className="block text-sm font-medium text-slate-700">Statement</label>
          <textarea
            required
            rows={3}
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            placeholder="Active customer = placed at least 1 order in the last 90 days"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {duplicates.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="font-semibold">Similar existing claims found:</div>
            <ul className="mt-1 list-disc pl-4">
              {duplicates.map((d) => (
                <li key={d.claim_id}>
                  {d.statement} ({Math.round(d.similarity * 100)}% match)
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Domain</label>
            <input
              type="text"
              required
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">SLO (days)</label>
            <input
              type="number"
              min={1}
              max={365}
              value={sloDays}
              onChange={(e) => setSloDays(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Owner Email (optional)</label>
          <input
            type="email"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            placeholder="Defaults to your email"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Source URL (optional)</label>
          <input
            type="text"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://notion.so/..."
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? "Creating..." : "Create Claim"}
        </button>
      </form>
    </div>
  );
}
