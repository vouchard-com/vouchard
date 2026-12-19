"use client";

import Link from "next/link";
import { useState } from "react";

export default function UploadPage() {
  const [schemaMsg, setSchemaMsg] = useState("");
  const [manifestMsg, setManifestMsg] = useState("");
  const [loading, setLoading] = useState(false);

  async function uploadSchema(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setSchemaMsg("");
    const formData = new FormData(e.currentTarget);
    const res = await fetch("/api/ingest/schema-yml", { method: "POST", body: formData });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setSchemaMsg(data.message || "Upload failed");
    } else {
      setSchemaMsg(`Created ${data.draftsCreated} draft claims (${data.skipped} skipped).`);
    }
  }

  async function uploadManifest(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setManifestMsg("");
    const formData = new FormData(e.currentTarget);
    const res = await fetch("/api/ingest/manifest", { method: "POST", body: formData });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setManifestMsg(data.message || "Upload failed");
    } else {
      setManifestMsg(
        `Parsed ${data.nodeCount} nodes (${data.modelCount} models, ${data.testCount} tests). ${data.changeCount} changes detected.`
      );
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Upload dbt Files</h1>
        <p className="text-sm text-slate-500">
          Import descriptions from <code>schema.yml</code> as drafts, or upload{" "}
          <code>manifest.json</code> to detect SQL &amp; definition drift.
        </p>
      </div>

      <form
        onSubmit={uploadSchema}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
      >
        <h2 className="text-base font-semibold text-slate-900">1. Upload schema.yml (Drafts)</h2>
        <input
          type="file"
          name="file"
          accept=".yml,.yaml"
          multiple
          required
          className="block w-full text-sm text-slate-600"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          Import schema.yml
        </button>
        {schemaMsg && (
          <div className="rounded bg-emerald-50 p-3 text-sm text-emerald-900">
            {schemaMsg}{" "}
            <Link href="/drafts" className="font-semibold underline">
              Review drafts →
            </Link>
          </div>
        )}
      </form>

      <form
        onSubmit={uploadManifest}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
      >
        <h2 className="text-base font-semibold text-slate-900">
          2. Upload target/manifest.json (Drift)
        </h2>
        <input
          type="file"
          name="file"
          accept=".json"
          required
          className="block w-full text-sm text-slate-600"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Upload manifest.json
        </button>
        {manifestMsg && (
          <div className="rounded bg-blue-50 p-3 text-sm text-blue-900">
            {manifestMsg}{" "}
            <Link href="/dashboard" className="font-semibold underline">
              View dashboard →
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}
