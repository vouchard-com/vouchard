export default function VerifyEmailPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Check your email</h1>
        <p className="mt-2 text-sm text-slate-600">
          A sign-in link has been sent to your email address (or printed to the server console in
          local dev).
        </p>
      </div>
    </div>
  );
}
