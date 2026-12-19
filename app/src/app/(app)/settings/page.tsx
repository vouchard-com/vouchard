"use client";

import { useEffect, useState } from "react";

export default function SettingsPage() {
  const [defaultOwnerEmail, setDefaultOwnerEmail] = useState("");
  const [defaultDomain, setDefaultDomain] = useState("customer");
  const [defaultSloDays, setDefaultSloDays] = useState(30);
  const [githubRepoFullName, setGithubRepoFullName] = useState("");
  const [githubBranchFilter, setGithubBranchFilter] = useState("main");
  const [githubWebhookSecret, setGithubWebhookSecret] = useState("");
  const [llmEnabled, setLlmEnabled] = useState(false);
  const [llmProvider, setLlmProvider] = useState("anthropic");
  const [llmModel, setLlmModel] = useState("");
  const [llmBaseUrl, setLlmBaseUrl] = useState("");
  const [llmApiKey, setLlmApiKey] = useState("");
  const [keyPresent, setKeyPresent] = useState(false);
  const [saved, setSaved] = useState("");

  useEffect(() => {
    fetch("/api/workspace/llm")
      .then((r) => r.json())
      .then((d) => {
        setLlmEnabled(Boolean(d.enabled));
        if (d.provider) setLlmProvider(d.provider);
        if (d.model) setLlmModel(d.model);
        if (d.baseUrl) setLlmBaseUrl(d.baseUrl);
        setKeyPresent(Boolean(d.keyPresent));
        if (d.githubRepoFullName) setGithubRepoFullName(d.githubRepoFullName);
        if (d.githubBranchFilter) setGithubBranchFilter(d.githubBranchFilter);
        if (d.defaultOwnerEmail) setDefaultOwnerEmail(d.defaultOwnerEmail);
        if (d.defaultDomain) setDefaultDomain(d.defaultDomain);
        if (d.defaultSloDays) setDefaultSloDays(d.defaultSloDays);
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaved("");
    const res = await fetch("/api/workspace/llm", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        defaultOwnerEmail,
        defaultDomain,
        defaultSloDays,
        githubRepoFullName,
        githubBranchFilter,
        ...(githubWebhookSecret ? { githubWebhookSecret } : {}),
        enabled: llmEnabled,
        provider: llmProvider,
        model: llmModel,
        baseUrl: llmBaseUrl,
        ...(llmApiKey ? { apiKey: llmApiKey } : {}),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setKeyPresent(Boolean(data.keyPresent));
      setLlmApiKey("");
      setGithubWebhookSecret("");
      setSaved("Settings saved.");
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Workspace Settings</h1>
        <p className="text-sm text-slate-500">
          Configure ingestion defaults, GitHub webhook, and optional BYO-Key LLM.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Ingestion Defaults</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="email"
              placeholder="Default owner email"
              value={defaultOwnerEmail}
              onChange={(e) => setDefaultOwnerEmail(e.target.value)}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              type="text"
              placeholder="Default domain"
              value={defaultDomain}
              onChange={(e) => setDefaultDomain(e.target.value)}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              type="number"
              min={1}
              max={365}
              value={defaultSloDays}
              onChange={(e) => setDefaultSloDays(Number(e.target.value))}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-5">
          <h2 className="text-sm font-semibold text-slate-900">GitHub Webhook</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="org/repo"
              value={githubRepoFullName}
              onChange={(e) => setGithubRepoFullName(e.target.value)}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              type="text"
              placeholder="Branch (main)"
              value={githubBranchFilter}
              onChange={(e) => setGithubBranchFilter(e.target.value)}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <input
            type="password"
            placeholder="Webhook secret (leave blank to keep existing)"
            value={githubWebhookSecret}
            onChange={(e) => setGithubWebhookSecret(e.target.value)}
            className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">BYO-Key LLM (Optional)</h2>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={llmEnabled}
                onChange={(e) => setLlmEnabled(e.target.checked)}
              />
              Enabled
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={llmProvider}
              onChange={(e) => setLlmProvider(e.target.value)}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm"
            >
              <option value="anthropic">Anthropic</option>
              <option value="openai">OpenAI</option>
              <option value="ollama">Ollama</option>
              <option value="custom">OpenAI-Compatible (Custom URL)</option>
            </select>
            <input
              type="text"
              placeholder="Model (e.g. claude-sonnet-4)"
              value={llmModel}
              onChange={(e) => setLlmModel(e.target.value)}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="Custom Base URL (optional, e.g. https://api.groq.com/openai/v1)"
            value={llmBaseUrl}
            onChange={(e) => setLlmBaseUrl(e.target.value)}
            className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
          />
          <input
            type="password"
            placeholder={keyPresent ? "API key stored (enter new to replace)" : "API key"}
            value={llmApiKey}
            onChange={(e) => setLlmApiKey(e.target.value)}
            className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>

        {saved && <p className="text-sm font-medium text-emerald-700">{saved}</p>}

        <button
          type="submit"
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Save Settings
        </button>
      </form>
    </div>
  );
}
