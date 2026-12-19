"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await signIn("email", { email, redirect: false, callbackUrl: "/dashboard" });
    setLoading(false);
    if (res?.error) {
      setError(res.error);
    } else {
      setSent(true);
    }
  }

  async function handleDevLogin() {
    if (!email) {
      setError("Enter an email first");
      return;
    }
    setLoading(true);
    await signIn("dev-login", { email, callbackUrl: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="inline-flex items-center rounded-lg bg-[#0b0d10] p-2">
          <img src="/logo.png" alt="Logo" width={32} height={32} className="block object-contain" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-slate-900">Sign in to your workspace</h1>
        <p className="mt-1 text-sm text-slate-500">
          Enter your work email to receive a magic link.
        </p>

        {sent ? (
          <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            Check your email (or terminal in dev mode) for the sign-in link sent to{" "}
            <strong>{email}</strong>.
          </div>
        ) : (
          <form onSubmit={handleMagicLink} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {loading ? "Sending..." : "Send magic link"}
            </button>
            {process.env.NODE_ENV !== "production" && (
              <button
                type="button"
                onClick={handleDevLogin}
                disabled={loading}
                className="w-full rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Dev Quick Sign-In (skip email)
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
